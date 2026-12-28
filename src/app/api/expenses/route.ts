import { randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { countExpenses, loadLedgerPayload, nextReceiptRef } from "@/lib/ledger";
import { assertSameOriginMutation, getLedger, jsonWithCookie } from "@/lib/session";
import { FREE_EXPENSE_LIMIT, MAX_EXPENSES } from "@/lib/types";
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

export async function POST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const ledger = await getLedger(request);
  if (!ledger) return Response.json({ error: "Start a ledger first." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const date = body.date;
  const childName = cleanText(body.childName, 60);
  const category = body.category;
  const description = cleanText(body.description, 200);
  const amountCents = body.amountCents;
  const paidBy = body.paidBy;
  const coparentSharePercent = body.coparentSharePercent;
  const status = body.status ?? "unpaid";
  const notes = cleanMultiline(body.notes, 500);
  const receipt = parseReceiptDataUrl(body.receiptDataUrl);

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

  const count = await countExpenses(ledger.id);
  if (count >= MAX_EXPENSES) {
    return Response.json({ error: "This ledger has reached its expense limit." }, { status: 400 });
  }
  if (!ledger.is_pro && count >= FREE_EXPENSE_LIMIT) {
    return Response.json(
      { error: "Free starter includes 10 expenses. Join Pro early access for unlimited tracking.", code: "FREE_LIMIT" },
      { status: 402 },
    );
  }

  const receiptRef = receipt ? await nextReceiptRef(ledger.id) : null;
  await sql(
    `insert into expenses (
       id, ledger_id, expense_date, child_name, category, description, amount_cents,
       paid_by, coparent_share_percent, status, notes, receipt_ref, receipt_jpeg, is_sample
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,false)`,
    [
      randomUUID(),
      ledger.id,
      date,
      childName,
      category,
      description,
      amountCents,
      paidBy,
      coparentSharePercent,
      status,
      notes,
      receiptRef,
      receipt,
    ],
  );

  const updated = await getLedger(request);
  if (!updated) return Response.json({ error: "Ledger not found." }, { status: 404 });
  return jsonWithCookie(await loadLedgerPayload(updated), null, 201);
}
