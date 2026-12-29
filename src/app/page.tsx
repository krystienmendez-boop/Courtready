import Link from "next/link";
import { ProButton } from "@/components/ProButton";

const steps = [
  {
    n: "01",
    title: "Set the case",
    body: "Add your name, your co-parent, the children, and the default split. Optional docket number included.",
  },
  {
    n: "02",
    title: "Log it in seconds",
    body: "Snap the receipt, pick the category, and save. Status stays Unpaid until you mark it Requested or Paid.",
  },
  {
    n: "03",
    title: "Export or request",
    body: "Download a formal PDF ledger, or copy a calm reimbursement note with the split math already done.",
  },
];

export default function HomePage() {
  return (
    <main>
      <header className="shell site-header">
        <Link href="/" className="site-brand">
          <span
            aria-hidden
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              background: "var(--teal)",
              color: "white",
              display: "grid",
              placeItems: "center",
              fontWeight: 800,
            }}
          >
            CR
          </span>
          <strong style={{ fontFamily: "var(--font-serif), Georgia, serif", fontSize: 22 }}>CourtReady</strong>
        </Link>
        <div className="site-actions">
          <ProButton className="btn btn-ghost" label="Join Early Access" />
          <Link href="/tracker" className="btn btn-primary">
            <span className="btn-label-full">Start Tracking Free</span>
            <span className="btn-label-short">Start free</span>
          </Link>
        </div>
      </header>

      <section className="shell" style={{ padding: "28px 0 48px", display: "grid", gap: 28 }}>
        <div className="card" style={{ padding: "36px 28px", display: "grid", gap: 22 }}>
          <p style={{ margin: 0, color: "var(--teal)", fontWeight: 750, letterSpacing: 0.4 }}>
            For single moms and co-parents
          </p>
          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-serif), Georgia, serif",
              fontSize: "clamp(36px, 7vw, 64px)",
              lineHeight: 1.05,
              maxWidth: 760,
            }}
          >
            Keep every kid expense. Walk in with a court-ready ledger.
          </h1>
          <p style={{ margin: 0, maxWidth: 640, fontSize: 19, lineHeight: 1.55, color: "var(--muted)" }}>
            Medical visits, daycare, school, clothes, and activities add up — and reimbursement gets lost in texts and screenshots.
            CourtReady lets you log a child expense and receipt from your phone, then export a clean PDF for mediation or family court.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <Link href="/tracker" className="btn btn-primary">
              Start Tracking Free
            </Link>
            <a href="#pricing" className="btn btn-secondary">
              See pricing
            </a>
          </div>
        </div>

        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          {steps.map((step) => (
            <article key={step.n} className="card" style={{ padding: 22 }}>
              <div style={{ color: "var(--teal)", fontWeight: 800, marginBottom: 10 }}>{step.n}</div>
              <h2 style={{ margin: "0 0 8px", fontFamily: "var(--font-serif), Georgia, serif", fontSize: 26 }}>{step.title}</h2>
              <p style={{ margin: 0, color: "var(--muted)", lineHeight: 1.5 }}>{step.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="pricing" className="shell" style={{ padding: "8px 0 72px" }}>
        <h2 style={{ fontFamily: "var(--font-serif), Georgia, serif", fontSize: 36, margin: "0 0 8px" }}>Simple, transparent pricing</h2>
        <p style={{ margin: "0 0 22px", color: "var(--muted)", maxWidth: 620 }}>
          Start free. Early Access: unlimited tracking free while Pro is in beta. No card required.
        </p>
        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          <article className="card" style={{ padding: 24 }}>
            <p style={{ margin: 0, color: "var(--muted)", fontWeight: 700 }}>Free starter</p>
            <h3 style={{ margin: "8px 0", fontSize: 34, fontFamily: "var(--font-serif), Georgia, serif" }}>$0</h3>
            <ul style={{ margin: "0 0 18px", paddingLeft: 18, color: "var(--muted)", lineHeight: 1.7 }}>
              <li>Up to 10 expenses</li>
              <li>Receipt photos and live balances</li>
              <li>Court-ready PDF export</li>
              <li>Reimbursement message generator</li>
            </ul>
            <Link href="/tracker" className="btn btn-secondary">
              Start Tracking Free
            </Link>
          </article>
          <article className="card" style={{ padding: 24, borderColor: "var(--teal)" }}>
            <p style={{ margin: 0, color: "var(--teal)", fontWeight: 700 }}>Pro</p>
            <h3 style={{ margin: "8px 0", fontSize: 34, fontFamily: "var(--font-serif), Georgia, serif" }}>
              $7<span style={{ fontSize: 18, color: "var(--muted)" }}>/mo</span>
            </h3>
            <ul style={{ margin: "0 0 18px", paddingLeft: 18, color: "var(--muted)", lineHeight: 1.7 }}>
              <li>Unlimited expenses</li>
              <li>Receipt storage</li>
              <li>Court-ready PDF exports</li>
              <li>Early Access: unlimited tracking free while Pro is in beta</li>
            </ul>
            <ProButton className="btn btn-primary" label="Join Early Access" />
          </article>
        </div>
      </section>
    </main>
  );
}
