import { recordAnalyticsEvent } from "@/lib/analytics";
import { assertSameOriginMutation } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  let body: { event?: unknown; path?: unknown; referrer?: unknown };
  try {
    body = (await request.json()) as { event?: unknown; path?: unknown; referrer?: unknown };
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const event = body.event === "pro_click" ? "pro_click" : body.event === "page_view" ? "page_view" : null;
  if (!event) return Response.json({ error: "Unknown event." }, { status: 400 });

  const { setCookie } = await recordAnalyticsEvent({
    request,
    kind: event,
    path: typeof body.path === "string" ? body.path : "",
    referrer: body.referrer,
  });

  const headers = new Headers({
    "content-type": "application/json",
    "cache-control": "private, no-store",
  });
  if (setCookie) headers.append("set-cookie", setCookie);
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}
