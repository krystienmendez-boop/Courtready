import { sql } from "./db";
import { dateOnly, receiptToDataUrl } from "./receipts";
import { parseChildren, type LedgerRow } from "./session";
import {
  FREE_EXPENSE_LIMIT,
  type Category,
  type Expense,
  type LedgerPayload,
  type PaidBy,
  type Status,
} from "./types";

type ExpenseRow = {
  id: string;
  expense_date: unknown;
  child_name: string;
  category: string;
  description: string;
  amount_cents: number;
  paid_by: string;
  coparent_share_percent: number;
  status: string;
  notes: string;
  receipt_ref: string | null;
  receipt_jpeg: unknown;
  is_sample: boolean;
};

export function settingsFromRow(row: LedgerRow) {
  return {
    parentName: row.parent_name,
    coparentName: row.coparent_name,
    caseNumber: row.case_number,
    children: parseChildren(row.children),
    defaultCoparentShare: Number(row.default_coparent_share),
    isPro: Boolean(row.is_pro),
    settingsFromSample: Boolean(row.settings_from_sample),
  };
}

export function expenseFromRow(row: ExpenseRow): Expense {
  return {
    id: row.id,
    date: dateOnly(row.expense_date),
    childName: row.child_name,
    category: row.category as Category,
    description: row.description,
    amountCents: Number(row.amount_cents),
    paidBy: row.paid_by as PaidBy,
    coparentSharePercent: Number(row.coparent_share_percent),
    status: row.status as Status,
    notes: row.notes,
    receiptRef: row.receipt_ref,
    receiptDataUrl: receiptToDataUrl(row.receipt_jpeg),
    isSample: Boolean(row.is_sample),
  };
}

export async function loadLedgerPayload(ledger: LedgerRow): Promise<LedgerPayload> {
  const rows = await sql<ExpenseRow>(
    `select id, expense_date::text as expense_date, child_name, category, description, amount_cents,
            paid_by, coparent_share_percent, status, notes, receipt_ref, receipt_jpeg, is_sample
     from expenses
     where ledger_id = $1
     order by expense_date asc, created_at asc`,
    [ledger.id],
  );
  const expenses = rows.map(expenseFromRow);
  return {
    settings: settingsFromRow(ledger),
    expenses,
    expenseCount: expenses.length,
    freeLimit: FREE_EXPENSE_LIMIT,
  };
}

export async function nextReceiptRef(ledgerId: string): Promise<string> {
  const rows = await sql<{ receipt_ref: string | null }>(
    `select receipt_ref from expenses where ledger_id = $1 and receipt_ref is not null`,
    [ledgerId],
  );
  let max = 0;
  for (const row of rows) {
    const match = /^R-(\d+)$/.exec(row.receipt_ref ?? "");
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `R-${String(max + 1).padStart(3, "0")}`;
}

export async function countExpenses(ledgerId: string): Promise<number> {
  const rows = await sql<{ count: string | number }>(
    `select count(*)::int as count from expenses where ledger_id = $1`,
    [ledgerId],
  );
  return Number(rows[0]?.count ?? 0);
}
