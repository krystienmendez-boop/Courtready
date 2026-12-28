import { createHash, randomBytes, randomUUID } from "node:crypto";
import { sql } from "./db";

export const LEDGER_COOKIE = "cr_ledger";

export type LedgerRow = {
  id: string;
  parent_name: string;
  coparent_name: string;
  case_number: string;
  children: string;
  default_coparent_share: number;
  is_pro: boolean;
  settings_from_sample: boolean;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function cookieHeader(token: string, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${LEDGER_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=31536000${secure}`;
}

export function assertSameOriginMutation(request: Request): Response | null {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "Request blocked." }, { status: 403 });
  }
  return null;
}

async function findLedgerByToken(token: string): Promise<LedgerRow | null> {
  const rows = await sql<LedgerRow>(
    `select id, parent_name, coparent_name, case_number, children, default_coparent_share, is_pro, settings_from_sample
     from ledgers where token_hash = $1`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function getLedger(request: Request): Promise<LedgerRow | null> {
  const token = readCookie(request, LEDGER_COOKIE);
  if (!token || token.length < 20 || token.length > 200) return null;
  return findLedgerByToken(token);
}

export async function getOrCreateLedger(
  request: Request,
): Promise<{ ledger: LedgerRow; setCookie: string | null }> {
  const existing = await getLedger(request);
  if (existing) return { ledger: existing, setCookie: null };

  const token = randomBytes(32).toString("base64url");
  const id = randomUUID();
  await sql(
    `insert into ledgers (id, token_hash) values ($1, $2)`,
    [id, hashToken(token)],
  );
  const ledger = await findLedgerByToken(token);
  if (!ledger) throw new Error("Could not create ledger");
  return { ledger, setCookie: cookieHeader(token, request) };
}

export function jsonWithCookie(body: unknown, setCookie: string | null, status = 200): Response {
  const headers = new Headers({
    "content-type": "application/json",
    "cache-control": "private, no-store",
  });
  if (setCookie) headers.append("set-cookie", setCookie);
  return new Response(JSON.stringify(body), { status, headers });
}

export function parseChildren(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string").slice(0, 12);
  } catch {
    return [];
  }
}
