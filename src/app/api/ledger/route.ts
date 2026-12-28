import { loadLedgerPayload } from "@/lib/ledger";
import { sql } from "@/lib/db";
import {
  assertSameOriginMutation,
  getLedger,
  getOrCreateLedger,
  jsonWithCookie,
} from "@/lib/session";
import {
  cleanText,
  isSharePercent,
  parseChildrenInput,
} from "@/lib/validate";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { ledger, setCookie } = await getOrCreateLedger(request);
  const payload = await loadLedgerPayload(ledger);
  return jsonWithCookie(payload, setCookie);
}

export async function PUT(request: Request) {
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

  const parentName = cleanText(body.parentName, 80);
  const coparentName = cleanText(body.coparentName, 80);
  const caseNumber = cleanText(body.caseNumber, 60);
  const children = parseChildrenInput(body.children);
  const defaultCoparentShare = body.defaultCoparentShare;

  if (!children) return Response.json({ error: "Add at least one child name." }, { status: 400 });
  if (!isSharePercent(defaultCoparentShare)) {
    return Response.json({ error: "Split must be a whole percent from 0 to 100." }, { status: 400 });
  }

  await sql(
    `update ledgers
     set parent_name = $2,
         coparent_name = $3,
         case_number = $4,
         children = $5,
         default_coparent_share = $6,
         settings_from_sample = false,
         updated_at = now()
     where id = $1`,
    [ledger.id, parentName, coparentName, caseNumber, JSON.stringify(children), defaultCoparentShare],
  );

  const updated = await getLedger(request);
  if (!updated) return Response.json({ error: "Ledger not found." }, { status: 404 });
  return jsonWithCookie(await loadLedgerPayload(updated), null);
}
