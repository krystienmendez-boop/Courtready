import { expenseShares, formatMoney, paidByLabel } from "./money";
import type { Expense, LedgerSettings } from "./types";

export function buildReimbursementMessage(settings: LedgerSettings, expenses: Expense[]): string {
  const unpaid = expenses
    .filter((expense) => expense.status === "unpaid")
    .sort((a, b) => a.date.localeCompare(b.date));

  const parent = settings.parentName.trim() || "Parent";
  const coparent = settings.coparentName.trim() || "Co-parent";
  const children = settings.children.length ? settings.children.join(", ") : "our child(ren)";

  const lines: string[] = [
    `Hello ${coparent},`,
    "",
    `This is a factual summary of shared expenses for ${children} that are currently marked unpaid.`,
  ];

  if (settings.caseNumber.trim()) {
    lines.push(`Case / docket: ${settings.caseNumber.trim()}`);
  }

  lines.push("");

  if (unpaid.length === 0) {
    lines.push("There are no unpaid expenses on the ledger right now.");
    lines.push("");
    lines.push("Thank you,");
    lines.push(parent);
    return lines.join("\n");
  }

  let owedToParent = 0;
  let owedToCoparent = 0;

  unpaid.forEach((expense, index) => {
    const shares = expenseShares(expense);
    const payer = paidByLabel(expense.paidBy, parent, coparent);
    lines.push(
      `${index + 1}. ${expense.date} — ${expense.childName} — ${expense.category}`,
    );
    lines.push(`   ${expense.description}`);
    lines.push(
      `   Total ${formatMoney(expense.amountCents)}. Split: ${parent} ${100 - expense.coparentSharePercent}% / ${coparent} ${expense.coparentSharePercent}%. Paid by ${payer}.`,
    );
    if (expense.paidBy === "me") {
      lines.push(`   ${coparent}'s share: ${formatMoney(shares.coparentShareCents)}.`);
      owedToParent += shares.coparentShareCents;
    } else {
      lines.push(`   ${parent}'s share: ${formatMoney(shares.yourShareCents)}.`);
      owedToCoparent += shares.yourShareCents;
    }
    if (expense.receiptRef) lines.push(`   Receipt ref: ${expense.receiptRef}.`);
    lines.push("");
  });

  const net = owedToParent - owedToCoparent;
  lines.push(`Unpaid items: ${unpaid.length}`);
  lines.push(`${coparent}'s unpaid share of expenses paid by ${parent}: ${formatMoney(owedToParent)}`);
  lines.push(`${parent}'s unpaid share of expenses paid by ${coparent}: ${formatMoney(owedToCoparent)}`);
  if (net > 0) {
    lines.push(`Net amount currently owed to ${parent}: ${formatMoney(net)}`);
  } else if (net < 0) {
    lines.push(`Net amount currently owed to ${coparent}: ${formatMoney(Math.abs(net))}`);
  } else {
    lines.push("Net balance on these unpaid items: $0.00");
  }
  lines.push("");
  lines.push("Please let me know if you have any questions about a specific item.");
  lines.push("");
  lines.push("Thank you,");
  lines.push(parent);

  return lines.join("\n");
}
