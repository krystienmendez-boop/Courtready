"use client";

import { FormEvent, useEffect, useState } from "react";
import { trackProClick } from "@/components/AnalyticsBeacon";
import { api } from "@/lib/client";

export function ProButton({ className, label }: { className?: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus("saving");
    setError("");
    try {
      await api("/api/ledger");
      await api("/api/waitlist", { method: "POST", body: JSON.stringify({ email }) });
      setStatus("done");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not save your email.");
    }
  }

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          trackProClick();
          setOpen(true);
        }}
      >
        {label}
      </button>
      {open ? (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="card" style={{ width: "min(440px, 100%)", padding: 22 }} onClick={(event) => event.stopPropagation()}>
            <h2 style={{ margin: "0 0 8px", fontFamily: "var(--font-serif), Georgia, serif" }}>Join Pro / Early Access</h2>
            <p style={{ margin: "0 0 16px", color: "var(--muted)", lineHeight: 1.5 }}>
              Early Access: unlimited tracking free while Pro is in beta. Leave your email to join the waitlist and unlock unlimited expenses on this device. Paid Pro will be $7/month later.
            </p>
            {status === "done" ? (
              <p style={{ margin: 0, color: "var(--teal-dark)", fontWeight: 700 }}>
                You are on the Early Access list. Unlimited tracking is unlocked on this device while Pro is in beta.
              </p>
            ) : (
              <form onSubmit={onSubmit} style={{ display: "grid", gap: 12 }}>
                <label className="field">
                  <span>Email</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@email.com"
                  />
                </label>
                {error ? <p style={{ margin: 0, color: "var(--rose)" }}>{error}</p> : null}
                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
                    Close
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={status === "saving"}>
                    {status === "saving" ? "Saving…" : "Join Early Access"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
