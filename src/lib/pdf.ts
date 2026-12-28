import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { categoryBreakdown, computeTotals, expenseShares, formatMoney, statusLabel } from "./money";
import type { Expense, LedgerSettings } from "./types";

type ExportInput = {
  settings: LedgerSettings;
  expenses: Expense[];
  dateFrom?: string;
  dateTo?: string;
};

function pdfSafe(value: string): string {
  return value
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "");
}

function lastTableY(doc: jsPDF): number {
  const table = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  return table?.finalY ?? 40;
}

async function imageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.width, height: image.height });
    image.onerror = () => reject(new Error("Could not read a receipt image."));
    image.src = dataUrl;
  });
}

export async function downloadLedgerPdf({ settings, expenses, dateFrom, dateTo }: ExportInput) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const generated = new Date();
  const parent = settings.parentName.trim() || "Parent";
  const coparent = settings.coparentName.trim() || "Co-parent";
  const children = settings.children.length ? settings.children.join(", ") : "Not listed";
  const sorted = [...expenses].sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description));
  const totals = computeTotals(sorted);
  const rangeLabel =
    dateFrom || dateTo
      ? `${dateFrom || "Earliest"} to ${dateTo || "Latest"}`
      : sorted.length
        ? `${sorted[0].date} to ${sorted[sorted.length - 1].date}`
        : "No expenses";

  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("times", "bold");
  doc.setFontSize(11);
  doc.text("COURTREADY  |  FAMILY COURT / MEDIATION EXHIBIT", margin, 18);

  doc.setTextColor(27, 36, 48);
  doc.setFont("times", "bold");
  doc.setFontSize(18);
  doc.text("Child Expense & Reimbursement Ledger", margin, 56);

  doc.setFont("times", "normal");
  doc.setFontSize(10);
  const meta = [
    pdfSafe(`Parent: ${parent}`),
    pdfSafe(`Co-parent: ${coparent}`),
    pdfSafe(`Case / docket: ${settings.caseNumber.trim() || "Not provided"}`),
    pdfSafe(`Child(ren): ${children}`),
    pdfSafe(`Date range: ${rangeLabel}`),
    pdfSafe(`Generated: ${generated.toLocaleString("en-US")}`),
  ];
  meta.forEach((line, index) => doc.text(line, margin, 76 + index * 13));

  const boxTop = 160;
  doc.setDrawColor(196, 186, 172);
  doc.setFillColor(247, 244, 238);
  doc.roundedRect(margin, boxTop, pageWidth - margin * 2, 78, 4, 4, "FD");
  doc.setFont("times", "bold");
  doc.setFontSize(11);
  doc.text("Summary totals", margin + 12, boxTop + 18);

  doc.setFont("times", "normal");
  doc.setFontSize(10);
  const summary = [
    [`Total expenses`, formatMoney(totals.totalCents)],
    [pdfSafe(`${parent}'s share`), formatMoney(totals.yourShareCents)],
    [pdfSafe(`${coparent}'s share`), formatMoney(totals.coparentShareCents)],
    [`Reimbursed to date`, formatMoney(totals.reimbursedCents)],
    [pdfSafe(`Net balance owed to ${parent}`), formatMoney(totals.netOwedToYouCents)],
  ];
  summary.forEach((row, index) => {
    const col = index < 3 ? 0 : 1;
    const rowIndex = index < 3 ? index : index - 3;
    const x = margin + 12 + col * 250;
    const y = boxTop + 36 + rowIndex * 14;
    doc.text(row[0], x, y);
    doc.text(row[1], x + 200, y, { align: "right" });
  });

  autoTable(doc, {
    startY: boxTop + 96,
    head: [["Date", "Child", "Category", "Description", "Total", "Split %", "Co-parent share", "Status", "Receipt"]],
    body: sorted.map((expense) => [
      expense.date,
      pdfSafe(expense.childName),
      pdfSafe(expense.category),
      pdfSafe(expense.description),
      formatMoney(expense.amountCents),
      `${expense.coparentSharePercent}%`,
      formatMoney(expenseShares(expense).coparentShareCents),
      statusLabel(expense.status),
      expense.receiptRef ?? "-",
    ]),
    styles: { font: "times", fontSize: 8, cellPadding: 4, textColor: [27, 36, 48] },
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [247, 244, 238] },
    margin: { left: margin, right: margin },
  });

  let y = lastTableY(doc) + 24;
  if (y > pageHeight - 160) {
    doc.addPage();
    y = 48;
  }

  doc.setFont("times", "bold");
  doc.setFontSize(12);
  doc.text("Category breakdown", margin, y);

  autoTable(doc, {
    startY: y + 8,
    head: [["Category", "Items", "Total", "Co-parent share"]],
    body: categoryBreakdown(sorted).map((row) => [
      pdfSafe(row.category),
      String(row.count),
      formatMoney(row.totalCents),
      formatMoney(row.coparentShareCents),
    ]),
    styles: { font: "times", fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: [27, 36, 48], textColor: 255 },
    margin: { left: margin, right: margin },
  });

  y = lastTableY(doc) + 28;
  if (y > pageHeight - 150) {
    doc.addPage();
    y = 48;
  }

  doc.setFont("times", "bold");
  doc.setFontSize(12);
  doc.text("Certification", margin, y);
  doc.setFont("times", "normal");
  doc.setFontSize(10);
  const certification =
    "I certify that this ledger is a true and complete record of the child-related expenses listed above, prepared from receipts and records in my possession, for use in reimbursement discussions, mediation, or family court. Amounts are stated in U.S. dollars. Split percentages reflect the allocation recorded for each item.";
  const wrapped = doc.splitTextToSize(certification, pageWidth - margin * 2);
  doc.text(wrapped, margin, y + 18);

  const signY = y + 18 + wrapped.length * 13 + 28;
  doc.line(margin, signY, margin + 220, signY);
  doc.line(margin + 260, signY, margin + 400, signY);
  doc.setFontSize(9);
  doc.text("Parent signature", margin, signY + 14);
  doc.text("Date", margin + 260, signY + 14);
  doc.line(margin, signY + 48, margin + 220, signY + 48);
  doc.text("Printed name", margin, signY + 62);

  const receipts = sorted.filter((expense) => expense.receiptDataUrl && expense.receiptRef);
  if (receipts.length) {
    doc.addPage();
    doc.setFillColor(15, 118, 110);
    doc.rect(0, 0, pageWidth, 28, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.text("RECEIPT APPENDIX", margin, 18);
    doc.setTextColor(27, 36, 48);
    doc.setFontSize(14);
    doc.text("Uploaded receipt images", margin, 52);
    doc.setFont("times", "normal");
    doc.setFontSize(10);
    doc.text("Each image is labeled with the Receipt Ref # used in the itemized table.", margin, 68);

    let cursorY = 88;
    for (const expense of receipts) {
      const dataUrl = expense.receiptDataUrl!;
      const size = await imageSize(dataUrl);
      const maxW = pageWidth - margin * 2;
      const maxH = 280;
      const scale = Math.min(maxW / size.width, maxH / size.height, 1);
      const drawW = size.width * scale;
      const drawH = size.height * scale;
      if (cursorY + drawH + 36 > pageHeight - 36) {
        doc.addPage();
        cursorY = 48;
      }
      doc.setFont("times", "bold");
      doc.setFontSize(10);
      doc.text(
        pdfSafe(`${expense.receiptRef}  |  ${expense.date}  |  ${expense.description}  |  ${formatMoney(expense.amountCents)}`),
        margin,
        cursorY,
      );
      doc.addImage(dataUrl, "JPEG", margin, cursorY + 8, drawW, drawH);
      cursorY += drawH + 28;
    }
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont("times", "normal");
    doc.setFontSize(8);
    doc.setTextColor(92, 103, 115);
    doc.text(`CourtReady ledger  |  Page ${page} of ${pageCount}`, margin, pageHeight - 20);
  }

  const stamp = generated.toISOString().slice(0, 10);
  doc.save(`CourtReady-Ledger-${stamp}.pdf`);
}
