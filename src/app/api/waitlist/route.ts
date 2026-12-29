import { randomUUID } from "node:crypto";
import { recordAnalyticsEvent } from "@/lib/analytics";
import { sql } from "@/lib/db";
import { grantEarlyAccess } from "@/lib/earlyAccess";
import { loadLedgerPayload } from "@/lib/ledger";
import { assertSameOriginMutation, getLedger, jsonWithCookie } from "@/lib/session";
import { isEmail } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  let body: { email?: unknown };
  try {
    body = (await request.json()) as { email?: unknown };
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!isEmail(body.email)) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const email = body.email.trim().toLowerCase();
  const ledger = await getLedger(request);

  await sql(
    `insert into waitlist (id, email, ledger_id)
     values ($1, $2, $3)
     on conflict ((lower(email))) do update set ledger_id = coalesce(excluded.ledger_id, waitlist.ledger_id)`,
    [randomUUID(), email, ledger?.id ?? null],
  );

  await recordAnalyticsEvent({
    request,
    kind: "signup",
    path: "/",
    referrer: request.headers.get("referer"),
  }).catch(() => undefined);

  if (ledger) {
    await grantEarlyAccess(ledger.id);
    const updated = await getLedger(request);
    if (updated) return jsonWithCookie({ ok: true, earlyAccess: true, ...(await loadLedgerPayload(updated)) }, null);
  }

  return jsonWithCookie({ ok: true }, null);
}
