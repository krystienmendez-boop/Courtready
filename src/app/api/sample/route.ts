import { randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { loadLedgerPayload } from "@/lib/ledger";
import { SAMPLE_EXPENSES, SAMPLE_SETTINGS } from "@/lib/sample";
import { assertSameOriginMutation, getLedger, jsonWithCookie } from "@/lib/session";
import { parseReceiptDataUrl } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const ledger = await getLedger(request);
  if (!ledger) return Response.json({ error: "Start a ledger first." }, { status: 401 });

  let body: { receipts?: unknown; replace?: unknown };
  try {
    body = (await request.json()) as { receipts?: unknown; replace?: unknown };
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const existing = await sql<{ count: number; real_count: number }>(
    `select count(*)::int as count,
            count(*) filter (where is_sample = false)::int as real_count
     from expenses where ledger_id = $1`,
    [ledger.id],
  );
  const realCount = Number(existing[0]?.real_count ?? 0);
  if (realCount > 0 && body.replace !== true) {
    return Response.json(
      { error: "This ledger already has your expenses. Confirm to replace them with sample data.", code: "HAS_REAL_DATA" },
      { status: 409 },
    );
  }

  const receipts = Array.isArray(body.receipts) ? body.receipts : [];
  if (receipts.length !== SAMPLE_EXPENSES.length) {
    return Response.json({ error: "Sample receipts are incomplete." }, { status: 400 });
  }

  const parsedReceipts: Buffer[] = [];
  for (const receipt of receipts) {
    const parsed = parseReceiptDataUrl(receipt);
    if (!parsed || parsed === "invalid") {
      return Response.json({ error: "Sample receipts must be JPEG images." }, { status: 400 });
    }
    parsedReceipts.push(parsed);
  }

  await sql(`delete from expenses where ledger_id = $1`, [ledger.id]);
  await sql(
    `update ledgers
     set parent_name = $2, coparent_name = $3, case_number = $4, children = $5,
         default_coparent_share = $6, settings_from_sample = true, updated_at = now()
     where id = $1`,
    [
      ledger.id,
      SAMPLE_SETTINGS.parentName,
      SAMPLE_SETTINGS.coparentName,
      SAMPLE_SETTINGS.caseNumber,
      JSON.stringify(SAMPLE_SETTINGS.children),
      SAMPLE_SETTINGS.defaultCoparentShare,
    ],
  );

  for (const [index, expense] of SAMPLE_EXPENSES.entries()) {
    await sql(
      `insert into expenses (
         id, ledger_id, expense_date, child_name, category, description, amount_cents,
         paid_by, coparent_share_percent, status, notes, receipt_ref, receipt_jpeg, is_sample
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true)`,
      [
        randomUUID(),
        ledger.id,
        expense.date,
        expense.childName,
        expense.category,
        expense.description,
        expense.amountCents,
        expense.paidBy,
        expense.coparentSharePercent,
        expense.status,
        expense.notes,
        `R-${String(index + 1).padStart(3, "0")}`,
        parsedReceipts[index],
      ],
    );
  }

  const updated = await getLedger(request);
  if (!updated) return Response.json({ error: "Ledger not found." }, { status: 404 });
  return jsonWithCookie(await loadLedgerPayload(updated), null);
}

export async function DELETE(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const ledger = await getLedger(request);
  if (!ledger) return Response.json({ error: "Start a ledger first." }, { status: 401 });

  await sql(`delete from expenses where ledger_id = $1 and is_sample = true`, [ledger.id]);

  const remaining = await sql<{ count: number }>(
    `select count(*)::int as count from expenses where ledger_id = $1`,
    [ledger.id],
  );
  if (ledger.settings_from_sample && Number(remaining[0]?.count ?? 0) === 0) {
    await sql(
      `update ledgers
       set parent_name = '', coparent_name = '', case_number = '', children = '[]',
           default_coparent_share = 50, settings_from_sample = false, updated_at = now()
       where id = $1`,
      [ledger.id],
    );
  }

  const updated = await getLedger(request);
  if (!updated) return Response.json({ error: "Ledger not found." }, { status: 404 });
  return jsonWithCookie(await loadLedgerPayload(updated), null);
}
