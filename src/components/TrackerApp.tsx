"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ProButton } from "@/components/ProButton";
import { api, compressReceipt, makeSampleReceipt } from "@/lib/client";
import { buildReimbursementMessage } from "@/lib/message";
import {
  computeTotals,
  expenseShares,
  formatMoney,
  nextStatus,
  paidByLabel,
  parseAmountToCents,
  statusLabel,
} from "@/lib/money";
import { downloadLedgerPdf } from "@/lib/pdf";
import { SAMPLE_EXPENSES } from "@/lib/sample";
import {
  CATEGORIES,
  EARLY_ACCESS_COPY,
  FREE_EXPENSE_LIMIT,
  type Category,
  type Expense,
  type LedgerPayload,
  type LedgerSettings,
  type PaidBy,
  type Status,
} from "@/lib/types";

type FormState = {
  date: string;
  childName: string;
  category: Category;
  description: string;
  amount: string;
  paidBy: PaidBy;
  coparentSharePercent: number;
  status: Status;
  notes: string;
  receiptDataUrl: string | null;
  clearReceipt: boolean;
};

const emptySettings: LedgerSettings = {
  parentName: "",
  coparentName: "",
  caseNumber: "",
  children: [],
  defaultCoparentShare: 50,
  isPro: false,
  settingsFromSample: false,
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function blankForm(settings: LedgerSettings): FormState {
  return {
    date: today(),
    childName: settings.children[0] ?? "",
    category: "Medical/Dental",
    description: "",
    amount: "",
    paidBy: "me",
    coparentSharePercent: settings.defaultCoparentShare,
    status: "unpaid",
    notes: "",
    receiptDataUrl: null,
    clearReceipt: false,
  };
}

export function TrackerApp() {
  const [payload, setPayload] = useState<LedgerPayload | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState<FormState>(blankForm(emptySettings));
  const [childFilter, setChildFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [copied, setCopied] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<string | null>(null);
  const [settingsDraft, setSettingsDraft] = useState({
    parentName: "",
    coparentName: "",
    caseNumber: "",
    childrenText: "",
    defaultCoparentShare: 50,
    customShare: "50",
  });

  const settings = payload?.settings ?? emptySettings;
  const expenses = useMemo(() => payload?.expenses ?? [], [payload]);

  async function refresh() {
    const data = await api<LedgerPayload>("/api/ledger");
    setPayload(data);
    return data;
  }

  useEffect(() => {
    refresh().catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Could not load your ledger.");
    });
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setSettingsOpen(false);
      setFormOpen(false);
      setMessageOpen(false);
      setPreviewReceipt(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => {
    return expenses.filter((expense) => {
      if (childFilter !== "all" && expense.childName !== childFilter) return false;
      if (categoryFilter !== "all" && expense.category !== categoryFilter) return false;
      if (statusFilter !== "all" && expense.status !== statusFilter) return false;
      if (dateFrom && expense.date < dateFrom) return false;
      if (dateTo && expense.date > dateTo) return false;
      return true;
    });
  }, [expenses, childFilter, categoryFilter, statusFilter, dateFrom, dateTo]);

  const totals = useMemo(() => computeTotals(filtered), [filtered]);
  const message = useMemo(() => buildReimbursementMessage(settings, expenses), [settings, expenses]);
  const hasSample = expenses.some((expense) => expense.isSample);
  const atFreeLimit = !settings.isPro && expenses.length >= FREE_EXPENSE_LIMIT;

  function openSettings() {
    setSettingsDraft({
      parentName: settings.parentName,
      coparentName: settings.coparentName,
      caseNumber: settings.caseNumber,
      childrenText: settings.children.join(", "),
      defaultCoparentShare: settings.defaultCoparentShare,
      customShare: String(settings.defaultCoparentShare),
    });
    setSettingsOpen(true);
  }

  function openCreate() {
    if (settings.children.length === 0) {
      setError("Add at least one child in case settings before logging an expense.");
      openSettings();
      return;
    }
    if (atFreeLimit) {
      setError(`Free starter includes 10 expenses. ${EARLY_ACCESS_COPY}.`);
      return;
    }
    setEditing(null);
    setForm(blankForm(settings));
    setFormOpen(true);
  }

  function openEdit(expense: Expense) {
    setEditing(expense);
    setForm({
      date: expense.date,
      childName: expense.childName,
      category: expense.category,
      description: expense.description,
      amount: (expense.amountCents / 100).toFixed(2),
      paidBy: expense.paidBy,
      coparentSharePercent: expense.coparentSharePercent,
      status: expense.status,
      notes: expense.notes,
      receiptDataUrl: expense.receiptDataUrl,
      clearReceipt: false,
    });
    setFormOpen(true);
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const children = settingsDraft.childrenText
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      const share = Number(settingsDraft.customShare);
      const data = await api<LedgerPayload>("/api/ledger", {
        method: "PUT",
        body: JSON.stringify({
          parentName: settingsDraft.parentName,
          coparentName: settingsDraft.coparentName,
          caseNumber: settingsDraft.caseNumber,
          children,
          defaultCoparentShare: share,
        }),
      });
      setPayload(data);
      setSettingsOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setBusy(false);
    }
  }

  async function saveExpense(event: FormEvent) {
    event.preventDefault();
    const amountCents = parseAmountToCents(form.amount);
    if (!amountCents) {
      setError("Enter a valid amount.");
      return;
    }
    setBusy(true);
    setError("");
    const body = {
      date: form.date,
      childName: form.childName,
      category: form.category,
      description: form.description,
      amountCents,
      paidBy: form.paidBy,
      coparentSharePercent: form.coparentSharePercent,
      status: form.status,
      notes: form.notes,
      receiptDataUrl: form.clearReceipt ? null : form.receiptDataUrl,
      clearReceipt: form.clearReceipt,
    };
    try {
      const data = editing
        ? await api<LedgerPayload>(`/api/expenses/${editing.id}`, { method: "PATCH", body: JSON.stringify(body) })
        : await api<LedgerPayload>("/api/expenses", { method: "POST", body: JSON.stringify(body) });
      setPayload(data);
      setFormOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that expense.");
    } finally {
      setBusy(false);
    }
  }

  async function cycleStatus(expense: Expense) {
    setBusy(true);
    setError("");
    try {
      const data = await api<LedgerPayload>(`/api/expenses/${expense.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus(expense.status) }),
      });
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setBusy(false);
    }
  }

  async function removeExpense(expense: Expense) {
    if (!confirm(`Delete ${expense.description}?`)) return;
    setBusy(true);
    try {
      const data = await api<LedgerPayload>(`/api/expenses/${expense.id}`, { method: "DELETE" });
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete that expense.");
    } finally {
      setBusy(false);
    }
  }

  async function loadSample() {
    const hasReal = expenses.some((expense) => !expense.isSample);
    if (hasReal && !confirm("Replace your current expenses with sample data?")) return;
    setBusy(true);
    setError("");
    try {
      const receipts = SAMPLE_EXPENSES.map((expense) =>
        makeSampleReceipt(expense.receiptLabel, formatMoney(expense.amountCents), expense.date),
      );
      const data = await api<LedgerPayload>("/api/sample", {
        method: "POST",
        body: JSON.stringify({ receipts, replace: hasReal }),
      });
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load sample data.");
    } finally {
      setBusy(false);
    }
  }

  async function clearSample() {
    setBusy(true);
    setError("");
    try {
      const data = await api<LedgerPayload>("/api/sample", { method: "DELETE" });
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear demo data.");
    } finally {
      setBusy(false);
    }
  }

  async function exportPdf() {
    setBusy(true);
    setError("");
    try {
      await downloadLedgerPdf({
        settings,
        expenses: filtered,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the PDF.");
    } finally {
      setBusy(false);
    }
  }

  async function onReceiptChange(file: File | undefined) {
    if (!file) return;
    try {
      const dataUrl = await compressReceipt(file);
      setForm((current) => ({ ...current, receiptDataUrl: dataUrl, clearReceipt: false }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that receipt.");
    }
  }

  const splitPresets = [50, 40, 30, 60, 70];

  return (
    <main className="shell" style={{ padding: "18px 0 40px" }}>
      <header className="site-header" style={{ marginBottom: 8 }}>
        <Link href="/" className="site-brand">
          <strong style={{ fontFamily: "var(--font-serif), Georgia, serif", fontSize: 24 }}>CourtReady</strong>
        </Link>
        <div className="site-actions">
          <ProButton className="btn btn-secondary" label={settings.isPro ? "Early Access" : "Join Early Access"} />
          <button type="button" className="btn btn-secondary" onClick={openSettings}>
            Case settings
          </button>
        </div>
      </header>

      {error ? (
        <div className="card" style={{ padding: 14, marginBottom: 14, color: "var(--rose)" }}>
          {error}
        </div>
      ) : null}

      <section className="card" style={{ padding: 20, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <p style={{ margin: 0, color: "var(--muted)" }}>Child expense ledger</p>
            <h1 style={{ margin: "4px 0 0", fontFamily: "var(--font-serif), Georgia, serif", fontSize: 32 }}>
              {settings.parentName || "Your ledger"}
              {settings.coparentName ? ` & ${settings.coparentName}` : ""}
            </h1>
            <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
              {settings.children.length ? settings.children.join(", ") : "Add children in case settings"}
              {settings.caseNumber ? ` · Case ${settings.caseNumber}` : ""}
              {` · Default split you ${100 - settings.defaultCoparentShare}% / co-parent ${settings.defaultCoparentShare}%`}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              Add expense
            </button>
            <button type="button" className="btn btn-secondary" onClick={hasSample ? clearSample : loadSample} disabled={busy}>
              {hasSample ? "Clear Demo Data" : "Load Sample Data"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setMessageOpen(true)}>
              Reimbursement message
            </button>
            <button type="button" className="btn btn-secondary" onClick={exportPdf} disabled={busy || filtered.length === 0}>
              Export court-ready PDF
            </button>
          </div>
        </div>
      </section>

      <section style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", marginBottom: 16 }}>
        {[
          ["Total logged", formatMoney(totals.totalCents)],
          ["Your share", formatMoney(totals.yourShareCents)],
          ["Co-parent share", formatMoney(totals.coparentShareCents)],
          ["Reimbursed", formatMoney(totals.reimbursedCents)],
          ["Net owed to you", formatMoney(totals.netOwedToYouCents)],
        ].map(([label, value]) => (
          <article key={label} className="card" style={{ padding: 16 }}>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 13, fontWeight: 700 }}>{label}</p>
            <p style={{ margin: "8px 0 0", fontSize: 24, fontWeight: 750 }}>{value}</p>
          </article>
        ))}
      </section>

      <section className="card" style={{ padding: 16, marginBottom: 16, display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
        <label className="field">
          <span>Child</span>
          <select value={childFilter} onChange={(event) => setChildFilter(event.target.value)}>
            <option value="all">All children</option>
            {settings.children.map((child) => (
              <option key={child} value={child}>
                {child}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Category</span>
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="all">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Status</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="requested">Requested</option>
            <option value="paid">Paid</option>
          </select>
        </label>
        <label className="field">
          <span>From</span>
          <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        </label>
        <label className="field">
          <span>To</span>
          <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        </label>
      </section>

      <section className="card" style={{ padding: 8 }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 28, textAlign: "center" }}>
            <h2 style={{ marginTop: 0, fontFamily: "var(--font-serif), Georgia, serif" }}>No expenses yet</h2>
            <p style={{ color: "var(--muted)" }}>Add your first receipt, or load sample data to see a populated ledger.</p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                Add expense
              </button>
              <button type="button" className="btn btn-secondary" onClick={loadSample}>
                Load Sample Data
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: "grid" }}>
            {filtered
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((expense) => {
                const shares = expenseShares(expense);
                return (
                  <article
                    key={expense.id}
                    style={{
                      display: "grid",
                      gap: 12,
                      padding: 14,
                      borderBottom: "1px solid var(--line)",
                      gridTemplateColumns: "88px 1fr",
                    }}
                  >
                    {expense.receiptDataUrl ? (
                      <button
                        type="button"
                        onClick={() => setPreviewReceipt(expense.receiptDataUrl)}
                        style={{ padding: 0, border: 0, background: "transparent", cursor: "pointer" }}
                        aria-label={`View receipt ${expense.receiptRef ?? ""}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={expense.receiptDataUrl}
                          alt={`Receipt ${expense.receiptRef ?? ""}`}
                          className="receipt-thumb"
                        />
                      </button>
                    ) : (
                      <div
                        style={{
                          width: 88,
                          height: 88,
                          borderRadius: 12,
                          background: "var(--stone)",
                          display: "grid",
                          placeItems: "center",
                          color: "var(--muted)",
                          fontSize: 12,
                        }}
                      >
                        No receipt
                      </div>
                    )}
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                        <div>
                          <strong>{expense.description}</strong>
                          <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 14 }}>
                            {expense.date} · {expense.childName} · {expense.category}
                            {expense.receiptRef ? ` · ${expense.receiptRef}` : ""}
                          </p>
                        </div>
                        <strong>{formatMoney(expense.amountCents)}</strong>
                      </div>
                      <p style={{ margin: "8px 0", color: "var(--muted)", fontSize: 14 }}>
                        Paid by {paidByLabel(expense.paidBy, settings.parentName, settings.coparentName)} · Co-parent share{" "}
                        {formatMoney(shares.coparentShareCents)} ({expense.coparentSharePercent}%)
                      </p>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <button
                          type="button"
                          className={`chip chip-${expense.status}`}
                          onClick={() => cycleStatus(expense)}
                          disabled={busy}
                        >
                          {statusLabel(expense.status)}
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={() => openEdit(expense)}>
                          Edit
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={() => removeExpense(expense)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
          </div>
        )}
      </section>

      {settingsOpen ? (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <form className="card" style={{ width: "min(560px, 100%)", padding: 22, display: "grid", gap: 12 }} onClick={(e) => e.stopPropagation()} onSubmit={saveSettings}>
            <h2 style={{ margin: 0, fontFamily: "var(--font-serif), Georgia, serif" }}>Case & split settings</h2>
            <label className="field">
              <span>Your name</span>
              <input value={settingsDraft.parentName} onChange={(e) => setSettingsDraft({ ...settingsDraft, parentName: e.target.value })} />
            </label>
            <label className="field">
              <span>Co-parent name</span>
              <input value={settingsDraft.coparentName} onChange={(e) => setSettingsDraft({ ...settingsDraft, coparentName: e.target.value })} />
            </label>
            <label className="field">
              <span>Case / docket # (optional)</span>
              <input value={settingsDraft.caseNumber} onChange={(e) => setSettingsDraft({ ...settingsDraft, caseNumber: e.target.value })} />
            </label>
            <label className="field">
              <span>Children (comma separated)</span>
              <input
                value={settingsDraft.childrenText}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, childrenText: e.target.value })}
                placeholder="Maya Hale, Leo Hale"
              />
            </label>
            <div className="field">
              <span>Default split — co-parent share</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {splitPresets.map((share) => (
                  <button
                    key={share}
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setSettingsDraft({ ...settingsDraft, defaultCoparentShare: share, customShare: String(share) })}
                  >
                    You {100 - share} / {share}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={0}
                max={100}
                value={settingsDraft.customShare}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    customShare: e.target.value,
                    defaultCoparentShare: Number(e.target.value),
                  })
                }
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setSettingsOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Save settings
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {formOpen ? (
        <div className="modal-backdrop" onClick={() => setFormOpen(false)}>
          <form
            className="card"
            style={{ width: "min(560px, 100%)", maxHeight: "92vh", overflow: "auto", padding: 22, display: "grid", gap: 12 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={saveExpense}
          >
            <h2 style={{ margin: 0, fontFamily: "var(--font-serif), Georgia, serif" }}>{editing ? "Edit expense" : "Quick-add expense"}</h2>
            <label className="field">
              <span>Date</span>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </label>
            <label className="field">
              <span>Child</span>
              <select required value={form.childName} onChange={(e) => setForm({ ...form, childName: e.target.value })}>
                <option value="">Select a child</option>
                {settings.children.map((child) => (
                  <option key={child} value={child}>
                    {child}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Category</span>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Category })}>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Vendor / description</span>
              <input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </label>
            <label className="field">
              <span>Total amount</span>
              <input required inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
            </label>
            <label className="field">
              <span>Paid by</span>
              <select value={form.paidBy} onChange={(e) => setForm({ ...form, paidBy: e.target.value as PaidBy })}>
                <option value="me">Me</option>
                <option value="coparent">Co-parent</option>
              </select>
            </label>
            <label className="field">
              <span>Co-parent split %</span>
              <input
                type="number"
                min={0}
                max={100}
                value={form.coparentSharePercent}
                onChange={(e) => setForm({ ...form, coparentSharePercent: Number(e.target.value) })}
              />
            </label>
            <label className="field">
              <span>Status</span>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Status })}>
                <option value="unpaid">Unpaid</option>
                <option value="requested">Requested</option>
                <option value="paid">Paid</option>
              </select>
            </label>
            <label className="field">
              <span>Notes</span>
              <textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            <label className="field">
              <span>Receipt image</span>
              <input type="file" accept="image/*" onChange={(e) => onReceiptChange(e.target.files?.[0])} />
            </label>
            {form.receiptDataUrl && !form.clearReceipt ? (
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={form.receiptDataUrl} alt="Receipt preview" style={{ width: "100%", maxHeight: 180, objectFit: "contain", borderRadius: 12 }} />
                <button type="button" className="btn btn-ghost" onClick={() => setForm({ ...form, clearReceipt: true, receiptDataUrl: null })}>
                  Remove receipt
                </button>
              </div>
            ) : null}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Save expense
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {previewReceipt ? (
        <div className="modal-backdrop" onClick={() => setPreviewReceipt(null)}>
          <div className="card" style={{ width: "min(520px, 100%)", padding: 16 }} onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewReceipt} alt="Receipt preview" style={{ width: "100%", borderRadius: 12 }} />
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setPreviewReceipt(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {messageOpen ? (
        <div className="modal-backdrop" onClick={() => setMessageOpen(false)}>
          <div className="card" style={{ width: "min(640px, 100%)", padding: 22 }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0, fontFamily: "var(--font-serif), Georgia, serif" }}>Court-safe reimbursement message</h2>
            <p style={{ color: "var(--muted)" }}>Unpaid items only. Neutral language, dates, and split math included.</p>
            <textarea readOnly value={message} rows={14} style={{ width: "100%", borderRadius: 14, border: "1px solid var(--line)", padding: 12 }} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setMessageOpen(false)}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  await navigator.clipboard.writeText(message);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? "Copied" : "Copy message"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
