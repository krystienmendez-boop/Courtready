import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getOwnerStatsToken, loadAnalyticsSummary, ownerTokenMatches } from "@/lib/analytics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Visitor analytics",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

type PageProps = {
  searchParams: Promise<{ key?: string | string[] }>;
};

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <article className="card" style={{ padding: 16 }}>
      <p style={{ margin: 0, color: "var(--muted)", fontSize: 13, fontWeight: 700 }}>{label}</p>
      <p style={{ margin: "8px 0 0", fontSize: 28, fontWeight: 750 }}>{value.toLocaleString("en-US")}</p>
    </article>
  );
}

export default async function OwnerStatsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const expected = await getOwnerStatsToken();
  if (!ownerTokenMatches(first(params.key), expected)) notFound();

  const stats = await loadAnalyticsSummary();

  return (
    <main className="shell" style={{ padding: "28px 0 48px", display: "grid", gap: 18 }}>
      <header>
        <p style={{ margin: 0, color: "var(--teal)", fontWeight: 750 }}>Owner only</p>
        <h1 style={{ margin: "6px 0 0", fontFamily: "var(--font-serif), Georgia, serif", fontSize: 36 }}>
          Visitor analytics
        </h1>
        <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
          First-party counts only. Expense and receipt data are never included.
        </p>
      </header>

      <section style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
        <StatCard label="Page views today" value={stats.pageViews.today} />
        <StatCard label="Page views 7 days" value={stats.pageViews.last7} />
        <StatCard label="Page views 30 days" value={stats.pageViews.last30} />
        <StatCard label="Page views all-time" value={stats.pageViews.allTime} />
        <StatCard label="Unique visitors today" value={stats.uniqueVisitors.today} />
        <StatCard label="Unique 7 days" value={stats.uniqueVisitors.last7} />
        <StatCard label="Unique 30 days" value={stats.uniqueVisitors.last30} />
        <StatCard label="Unique all-time" value={stats.uniqueVisitors.allTime} />
        <StatCard label="Pro clicks all-time" value={stats.proClicks.allTime} />
        <StatCard label="Sign-ups all-time" value={stats.signups.allTime} />
      </section>

      <section className="card" style={{ padding: 18 }}>
        <h2 style={{ marginTop: 0, fontFamily: "var(--font-serif), Georgia, serif" }}>Top pages</h2>
        {stats.topPages.length === 0 ? (
          <p style={{ color: "var(--muted)" }}>No page views yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "8px 0" }}>Page</th>
                <th style={{ textAlign: "right", padding: "8px 0" }}>Views</th>
              </tr>
            </thead>
            <tbody>
              {stats.topPages.map((row) => (
                <tr key={row.path}>
                  <td style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>{row.path}</td>
                  <td style={{ padding: "8px 0", borderTop: "1px solid var(--line)", textAlign: "right" }}>{row.views}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ padding: 18 }}>
        <h2 style={{ marginTop: 0, fontFamily: "var(--font-serif), Georgia, serif" }}>Referrers</h2>
        {stats.referrers.length === 0 ? (
          <p style={{ color: "var(--muted)" }}>No referrers yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "8px 0" }}>Source</th>
                <th style={{ textAlign: "right", padding: "8px 0" }}>Visits</th>
              </tr>
            </thead>
            <tbody>
              {stats.referrers.map((row) => (
                <tr key={row.host}>
                  <td style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>{row.host}</td>
                  <td style={{ padding: "8px 0", borderTop: "1px solid var(--line)", textAlign: "right" }}>{row.visits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ padding: 18 }}>
        <h2 style={{ marginTop: 0, fontFamily: "var(--font-serif), Georgia, serif" }}>Last 30 days</h2>
        {stats.daily.length === 0 ? (
          <p style={{ color: "var(--muted)" }}>No daily rows yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "8px 0" }}>Day</th>
                <th style={{ textAlign: "right", padding: "8px 0" }}>Views</th>
                <th style={{ textAlign: "right", padding: "8px 0" }}>Uniques</th>
              </tr>
            </thead>
            <tbody>
              {stats.daily.map((row) => (
                <tr key={row.day}>
                  <td style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>{row.day}</td>
                  <td style={{ padding: "8px 0", borderTop: "1px solid var(--line)", textAlign: "right" }}>{row.pageViews}</td>
                  <td style={{ padding: "8px 0", borderTop: "1px solid var(--line)", textAlign: "right" }}>
                    {row.uniqueVisitors}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
