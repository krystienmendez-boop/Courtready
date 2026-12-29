import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import { readCookie } from "./session";

export const VISITOR_COOKIE = "cr_vid";
export const OWNER_STATS_PATH = "/owner-stats";

const TRACKED_PATHS = new Set(["/", "/tracker"]);
const TRACKED_EVENTS = new Set(["page_view", "pro_click", "signup"]);
const MAX_EVENTS_PER_MINUTE = 40;
const MAX_NETWORK_EVENTS_PER_MINUTE = 60;
const MAX_GLOBAL_EVENTS_PER_MINUTE = 2000;

export type AnalyticsEventKind = "page_view" | "pro_click" | "signup";

export type PeriodCounts = {
  today: number;
  last7: number;
  last30: number;
  allTime: number;
};

export type AnalyticsSummary = {
  pageViews: PeriodCounts;
  uniqueVisitors: PeriodCounts;
  proClicks: PeriodCounts;
  signups: PeriodCounts;
  topPages: { path: string; views: number }[];
  referrers: { host: string; visits: number }[];
  daily: { day: string; pageViews: number; uniqueVisitors: number }[];
};

function published(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

function utcDay(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function hmac(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

async function readSecret(name: string): Promise<string | null> {
  const rows = await sql<{ value: string }>(`select value from analytics_secrets where name = $1`, [name]);
  return rows[0]?.value ?? null;
}

async function getOrCreateSecret(name: string): Promise<string> {
  const existing = await readSecret(name);
  if (existing) return existing;
  const value = randomBytes(32).toString("hex");
  await sql(
    `insert into analytics_secrets (name, value) values ($1, $2)
     on conflict (name) do nothing`,
    [name, value],
  );
  return (await readSecret(name)) ?? value;
}

function readRuntimeEnv(name: string): string {
  // Bracket access keeps Next from baking a build-time empty value into the server bundle.
  return (process.env[name] ?? "").trim();
}

export async function getOwnerStatsToken(): Promise<string> {
  const fromEnv = readRuntimeEnv("OWNER_STATS_TOKEN");
  if (fromEnv) return fromEnv;
  if (published() || readRuntimeEnv("CURSOR_APP_ID")) return "";
  return getOrCreateSecret("local_owner_stats_token");
}

function safeEqual(leftValue: string, rightValue: string): boolean {
  const left = Buffer.from(leftValue);
  const right = Buffer.from(rightValue);
  if (left.length !== right.length) {
    timingSafeEqual(right, right);
    return false;
  }
  return timingSafeEqual(left, right);
}

function stripOwnerKeyNoise(value: string): string {
  return value.replace(/^\uFEFF/, "").trim().replace(/\/+$/g, "").trim();
}

export function ownerKeyCandidates(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const candidates = new Set<string>();
  const consider = (value: string) => {
    const cleaned = stripOwnerKeyNoise(value);
    if (!cleaned) return;
    candidates.add(cleaned);
    if (cleaned.includes(" ")) candidates.add(cleaned.replace(/ /g, "+"));
  };

  consider(raw);
  let current = raw;
  for (let i = 0; i < 3; i += 1) {
    if (!/%[0-9A-Fa-f]{2}/.test(current) && !current.includes("+")) break;
    try {
      const decoded = decodeURIComponent(current.replace(/\+/g, "%2B"));
      if (decoded === current) break;
      current = decoded;
      consider(current);
    } catch {
      break;
    }
  }
  return [...candidates];
}

export function ownerTokenMatches(provided: string | null | undefined, expected: string): boolean {
  const want = stripOwnerKeyNoise(expected);
  if (!provided || !want || want.length < 16) return false;
  return ownerKeyCandidates(provided).some((candidate) => safeEqual(candidate, want));
}

export function normalizeTrackedPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.split("?")[0]?.split("#")[0] ?? "";
  if (path === "/tracker" || path === "/tracker/") return "/tracker";
  if (path === "/" || path === "") return "/";
  return TRACKED_PATHS.has(path) ? path : null;
}

export function classifyReferrer(raw: unknown, requestHost: string): string {
  if (typeof raw !== "string" || raw.trim() === "") return "direct";
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    const self = requestHost.replace(/^www\./, "").toLowerCase().split(":")[0] ?? "";
    if (!host || host === self) return "internal";
    if (host === "x.com" || host === "twitter.com" || host === "t.co" || host.endsWith(".x.com")) return "x.com";
    if (host === "pinterest.com" || host.endsWith(".pinterest.com") || host === "pin.it") return "pinterest";
    if (host === "reddit.com" || host.endsWith(".reddit.com") || host === "redd.it") return "reddit";
    return host.slice(0, 120);
  } catch {
    return "direct";
  }
}

function requestHost(request: Request): string {
  try {
    return new URL(request.url).host;
  } catch {
    return "";
  }
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function visitorCookieHeader(visitorId: string, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${VISITOR_COOKIE}=${encodeURIComponent(visitorId)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=31536000${secure}`;
}

export function readVisitorId(request: Request): string | null {
  const value = readCookie(request, VISITOR_COOKIE);
  if (!value || value.length < 16 || value.length > 80) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  return value;
}

async function visitorHashFor(request: Request, visitorId: string | null): Promise<string> {
  const pepper = await getOrCreateSecret("visitor_pepper");
  const day = utcDay();
  const dailySalt = hmac(pepper, `day:${day}`);
  if (visitorId) return hmac(pepper, `vid:${visitorId}`);
  return hmac(dailySalt, `ip:${clientIp(request)}`);
}

async function networkHashFor(request: Request): Promise<string> {
  const pepper = await getOrCreateSecret("visitor_pepper");
  const dailySalt = hmac(pepper, `day:${utcDay()}`);
  return hmac(dailySalt, `net:${clientIp(request)}`);
}

async function recentVisitorEventCount(visitorHash: string): Promise<number> {
  const rows = await sql<{ count: number }>(
    `select count(*)::int as count
     from analytics_events
     where visitor_hash = $1 and occurred_at > now() - interval '1 minute'`,
    [visitorHash],
  );
  return Number(rows[0]?.count ?? 0);
}

async function recentNetworkEventCount(networkHash: string): Promise<number> {
  const rows = await sql<{ count: number }>(
    `select count(*)::int as count
     from analytics_events
     where network_hash = $1 and occurred_at > now() - interval '1 minute'`,
    [networkHash],
  );
  return Number(rows[0]?.count ?? 0);
}

async function recentGlobalEventCount(): Promise<number> {
  const rows = await sql<{ count: number }>(
    `select count(*)::int as count
     from analytics_events
     where occurred_at > now() - interval '1 minute'`,
  );
  return Number(rows[0]?.count ?? 0);
}

export async function recordAnalyticsEvent(input: {
  request: Request;
  kind: AnalyticsEventKind;
  path: string;
  referrer?: unknown;
}): Promise<{ setCookie: string | null }> {
  if (!TRACKED_EVENTS.has(input.kind)) return { setCookie: null };
  const path = normalizeTrackedPath(input.path);
  if (!path) return { setCookie: null };

  let visitorId = readVisitorId(input.request);
  let setCookie: string | null = null;
  if (!visitorId) {
    visitorId = randomBytes(24).toString("base64url");
    setCookie = visitorCookieHeader(visitorId, input.request);
  }

  const visitorHash = await visitorHashFor(input.request, visitorId);
  const networkHash = await networkHashFor(input.request);
  if (
    (await recentVisitorEventCount(visitorHash)) >= MAX_EVENTS_PER_MINUTE ||
    (await recentNetworkEventCount(networkHash)) >= MAX_NETWORK_EVENTS_PER_MINUTE ||
    (await recentGlobalEventCount()) >= MAX_GLOBAL_EVENTS_PER_MINUTE
  ) {
    return { setCookie };
  }

  await sql(
    `insert into analytics_events (id, day, kind, path, referrer_host, visitor_hash, network_hash)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      randomUUID(),
      utcDay(),
      input.kind,
      path,
      classifyReferrer(input.referrer, requestHost(input.request)),
      visitorHash,
      networkHash,
    ],
  );
  return { setCookie };
}

async function countKind(kind: AnalyticsEventKind, sinceDay: string | null): Promise<number> {
  const rows = sinceDay
    ? await sql<{ count: number }>(
        `select count(*)::int as count from analytics_events where kind = $1 and day >= $2`,
        [kind, sinceDay],
      )
    : await sql<{ count: number }>(`select count(*)::int as count from analytics_events where kind = $1`, [kind]);
  return Number(rows[0]?.count ?? 0);
}

async function countUnique(sinceDay: string | null): Promise<number> {
  const rows = sinceDay
    ? await sql<{ count: number }>(
        `select count(distinct visitor_hash)::int as count
         from analytics_events
         where kind = 'page_view' and day >= $1`,
        [sinceDay],
      )
    : await sql<{ count: number }>(
        `select count(distinct visitor_hash)::int as count
         from analytics_events
         where kind = 'page_view'`,
      );
  return Number(rows[0]?.count ?? 0);
}

function daysAgo(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - (days - 1));
  return utcDay(date);
}

async function periodCounts(kind: AnalyticsEventKind): Promise<PeriodCounts> {
  const today = utcDay();
  return {
    today: await countKind(kind, today),
    last7: await countKind(kind, daysAgo(7)),
    last30: await countKind(kind, daysAgo(30)),
    allTime: await countKind(kind, null),
  };
}

export async function loadAnalyticsSummary(): Promise<AnalyticsSummary> {
  const today = utcDay();
  const [pageViews, uniqueToday, unique7, unique30, uniqueAll, proClicks, signups, topPages, referrers, daily] =
    await Promise.all([
      periodCounts("page_view"),
      countUnique(today),
      countUnique(daysAgo(7)),
      countUnique(daysAgo(30)),
      countUnique(null),
      periodCounts("pro_click"),
      periodCounts("signup"),
      sql<{ path: string; views: number }>(
        `select path, count(*)::int as views
         from analytics_events
         where kind = 'page_view'
         group by path
         order by views desc, path asc
         limit 20`,
      ),
      sql<{ host: string; visits: number }>(
        `select referrer_host as host, count(*)::int as visits
         from analytics_events
         where kind = 'page_view'
         group by referrer_host
         order by visits desc, host asc
         limit 20`,
      ),
      sql<{ day: string; page_views: number; unique_visitors: number }>(
        `select day::text as day,
                count(*)::int as page_views,
                count(distinct visitor_hash)::int as unique_visitors
         from analytics_events
         where kind = 'page_view' and day >= $1
         group by day
         order by day desc`,
        [daysAgo(30)],
      ),
    ]);

  return {
    pageViews,
    uniqueVisitors: { today: uniqueToday, last7: unique7, last30: unique30, allTime: uniqueAll },
    proClicks,
    signups,
    topPages: topPages.map((row) => ({ path: row.path, views: Number(row.views) })),
    referrers: referrers.map((row) => ({ host: row.host, visits: Number(row.visits) })),
    daily: daily.map((row) => ({
      day: String(row.day).slice(0, 10),
      pageViews: Number(row.page_views),
      uniqueVisitors: Number(row.unique_visitors),
    })),
  };
}
