import { sql } from "@/lib/db";
import { loadLedgerPayload, nextReceiptRef } from "@/lib/ledger";
import { assertSameOriginMutation, getLedger, jsonWithCookie } from "@/lib/session";
import {
  cleanMultiline,
  cleanText,
  isCategory,
  isDate,
  isPaidBy,
  isSharePercent,
  isStatus,
  parseReceiptDataUrl,
} from "@/lib/validate";

export const runtime = "nodejs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const ledger = await getLedger(request);
  if (!ledger) return Response.json({ error: "Start a ledger first." }, { status: 401 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Expense not found." }, { status: 404 });

  const existing = await sql<{ id: string; receipt_ref: string | null }>(
    `select id, receipt_ref from expenses where id = $1 and ledger_id = $2`,
    [id, ledger.id],
  );
  if (!existing[0]) return Response.json({ error: "Expense not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  if (body.status !== undefined && Object.keys(body).length === 1) {
    if (!isStatus(body.status)) return Response.json({ error: "Choose a status." }, { status: 400 });
    await sql(
      `update expenses set status = $3, updated_at = now() where id = $1 and ledger_id = $2`,
      [id, ledger.id, body.status],
    );
    const updated = await getLedger(request);
    if (!updated) return Response.json({ error: "Ledger not found." }, { status: 404 });
    return jsonWithCookie(await loadLedgerPayload(updated), null);
  }

  const date = body.date;
  const childName = cleanText(body.childName, 60);
  const category = body.category;
  const description = cleanText(body.description, 200);
  const amountCents = body.amountCents;
  const paidBy = body.paidBy;
  const coparentSharePercent = body.coparentSharePercent;
  const status = body.status;
  const notes = cleanMultiline(body.notes, 500);
  const receipt = parseReceiptDataUrl(body.receiptDataUrl);
  const clearReceipt = body.clearReceipt === true;

  if (!isDate(date)) return Response.json({ error: "Enter a valid date." }, { status: 400 });
  if (!childName) return Response.json({ error: "Choose a child." }, { status: 400 });
  if (!isCategory(category)) return Response.json({ error: "Choose a category." }, { status: 400 });
  if (!description) return Response.json({ error: "Add a vendor or description." }, { status: 400 });
  if (typeof amountCents !== "number" || !Number.isInteger(amountCents) || amountCents <= 0 || amountCents > 100_000_000) {
    return Response.json({ error: "Enter a valid amount." }, { status: 400 });
  }
  if (!isPaidBy(paidBy)) return Response.json({ error: "Choose who paid." }, { status: 400 });
  if (!isSharePercent(coparentSharePercent)) {
    return Response.json({ error: "Split must be a whole percent from 0 to 100." }, { status: 400 });
  }
  if (!isStatus(status)) return Response.json({ error: "Choose a status." }, { status: 400 });
  if (receipt === "invalid") {
    return Response.json({ error: "Receipt must be a compressed JPEG under 350 KB." }, { status: 400 });
  }

  let receiptRef = existing[0].receipt_ref;
  if (clearReceipt) {
    receiptRef = null;
    await sql(
      `update expenses
       set expense_date = $3, child_name = $4, category = $5, description = $6, amount_cents = $7,
           paid_by = $8, coparent_share_percent = $9, status = $10, notes = $11,
           receipt_ref = null, receipt_jpeg = null, is_sample = false, updated_at = now()
       where id = $1 and ledger_id = $2`,
      [id, ledger.id, date, childName, category, description, amountCents, paidBy, coparentSharePercent, status, notes],
    );
  } else if (receipt) {
    if (!receiptRef) receiptRef = await nextReceiptRef(ledger.id);
    await sql(
      `update expenses
       set expense_date = $3, child_name = $4, category = $5, description = $6, amount_cents = $7,
           paid_by = $8, coparent_share_percent = $9, status = $10, notes = $11,
           receipt_ref = $12, receipt_jpeg = $13, is_sample = false, updated_at = now()
       where id = $1 and ledger_id = $2`,
      [id, ledger.id, date, childName, category, description, amountCents, paidBy, coparentSharePercent, status, notes, receiptRef, receipt],
    );
  } else {
    await sql(
      `update expenses
       set expense_date = $3, child_name = $4, category = $5, description = $6, amount_cents = $7,
           paid_by = $8, coparent_share_percent = $9, status = $10, notes = $11,
           is_sample = false, updated_at = now()
       where id = $1 and ledger_id = $2`,
      [id, ledger.id, date, childName, category, description, amountCents, paidBy, coparentSharePercent, status, notes],
    );
  }

  const updated = await getLedger(request);
  if (!updated) return Response.json({ error: "Ledger not found." }, { status: 404 });
  return jsonWithCookie(await loadLedgerPayload(updated), null);
}

export async function DELETE(request: Request, context: RouteContext) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const ledger = await getLedger(request);
  if (!ledger) return Response.json({ error: "Start a ledger first." }, { status: 401 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Expense not found." }, { status: 404 });

  const deleted = await sql<{ id: string }>(
    `delete from expenses where id = $1 and ledger_id = $2 returning id`,
    [id, ledger.id],
  );
  if (!deleted[0]) return Response.json({ error: "Expense not found." }, { status: 404 });

  const updated = await getLedger(request);
  if (!updated) return Response.json({ error: "Ledger not found." }, { status: 404 });
  return jsonWithCookie(await loadLedgerPayload(updated), null);
}
