import type { Expense, PaidBy } from "./types";

export function formatMoney(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${(abs / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function parseAmountToCents(value: string): number | null {
  const cleaned = value.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  if (!Number.isFinite(cents) || cents <= 0 || cents > 100_000_000) return null;
  return cents;
}

export function shareCents(amountCents: number, percent: number): number {
  return Math.round((amountCents * percent) / 100);
}

export function expenseShares(expense: Pick<Expense, "amountCents" | "coparentSharePercent">) {
  const coparentShareCents = shareCents(expense.amountCents, expense.coparentSharePercent);
  return {
    coparentShareCents,
    yourShareCents: expense.amountCents - coparentShareCents,
  };
}

export function statusLabel(status: Expense["status"]): string {
  if (status === "unpaid") return "Unpaid";
  if (status === "requested") return "Requested";
  return "Paid";
}

export function nextStatus(status: Expense["status"]): Expense["status"] {
  if (status === "unpaid") return "requested";
  if (status === "requested") return "paid";
  return "unpaid";
}

export function paidByLabel(paidBy: PaidBy, parentName: string, coparentName: string): string {
  if (paidBy === "me") return parentName.trim() || "You";
  return coparentName.trim() || "Co-parent";
}

export type LedgerTotals = {
  totalCents: number;
  yourShareCents: number;
  coparentShareCents: number;
  reimbursedCents: number;
  netOwedToYouCents: number;
};

export function computeTotals(expenses: Expense[]): LedgerTotals {
  let totalCents = 0;
  let yourShareCents = 0;
  let coparentShareCents = 0;
  let reimbursedCents = 0;
  let netOwedToYouCents = 0;

  for (const expense of expenses) {
    const shares = expenseShares(expense);
    totalCents += expense.amountCents;
    yourShareCents += shares.yourShareCents;
    coparentShareCents += shares.coparentShareCents;

    const outstandingShare =
      expense.paidBy === "me" ? shares.coparentShareCents : shares.yourShareCents;

    if (expense.status === "paid") {
      reimbursedCents += outstandingShare;
    } else if (expense.paidBy === "me") {
      netOwedToYouCents += shares.coparentShareCents;
    } else {
      netOwedToYouCents -= shares.yourShareCents;
    }
  }

  return {
    totalCents,
    yourShareCents,
    coparentShareCents,
    reimbursedCents,
    netOwedToYouCents,
  };
}

export function categoryBreakdown(expenses: Expense[]) {
  const map = new Map<string, { count: number; totalCents: number; coparentShareCents: number }>();
  for (const expense of expenses) {
    const current = map.get(expense.category) ?? { count: 0, totalCents: 0, coparentShareCents: 0 };
    current.count += 1;
    current.totalCents += expense.amountCents;
    current.coparentShareCents += expenseShares(expense).coparentShareCents;
    map.set(expense.category, current);
  }
  return [...map.entries()]
    .map(([category, values]) => ({ category, ...values }))
    .sort((a, b) => b.totalCents - a.totalCents);
}
