import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type {
  ComputedRow,
  MerchantTileData,
  ReceiptCategory,
  ReconciliationResult,
} from "../types";
import {
  formatCurrencyAmount,
  formatDisplayDate,
  fromMinorUnits,
  normalizeMerchantName,
} from "./engine";

interface PdfReportInput {
  computedRows: ComputedRow[];
  merchantTiles: MerchantTileData[];
  reconciliation: ReconciliationResult;
}

const BRAND_BLUE: [number, number, number] = [0, 110, 255];
const INK_DARK: [number, number, number] = [17, 24, 39];
const INK_MUTED: [number, number, number] = [90, 102, 122];
const BORDER_LIGHT: [number, number, number] = [214, 224, 240];
const SURFACE_TINT: [number, number, number] = [245, 249, 255];
const WHITE: [number, number, number] = [255, 255, 255];

/**
 * Normalizes characters outside Helvetica's WinAnsiEncoding so standard PDF fonts
 * render cleanly on all viewers and printers without garbled glyphs.
 */
function sanitizePdfText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/✓/g, "Verified")
    .replace(/≠/g, "!=")
    .replace(/⚠/g, "[!]")
    .replace(/₹/g, "INR ")
    .replace(/₩/g, "KRW ")
    .replace(/→/g, "->")
    .replace(/←/g, "<-")
    .replace(/↗/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF\u20AC\u2013\u2014]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatPdfMoney(
  amount: number | null | undefined,
  currency: string
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "-";
  }
  return sanitizePdfText(formatCurrencyAmount(amount, currency));
}

function getLastTableFinalY(doc: jsPDF, fallback: number): number {
  const docWithAutoTable = doc as jsPDF & {
    lastAutoTable?: { finalY?: number };
  };
  return docWithAutoTable.lastAutoTable?.finalY ?? fallback;
}

export function generateLedgerPdfReport({
  computedRows,
  merchantTiles,
  reconciliation,
}: PdfReportInput): void {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10);
  const generatedLabel = now.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  // Top architectural accent bar
  doc.setFillColor(...BRAND_BLUE);
  doc.rect(0, 0, pageWidth, 4, "F");

  // Report Header
  let cursorY = 16;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...BRAND_BLUE);
  doc.text("SHOEBOX", marginX, cursorY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(...INK_DARK);
  doc.text("Receipt Ledger & Spend Audit Report", marginX, cursorY + 6);

  // Right-aligned metadata & reconciliation badge
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...INK_MUTED);
  doc.text(`Generated ${sanitizePdfText(generatedLabel)}`, pageWidth - marginX, cursorY - 2, {
    align: "right",
  });

  const statusText = reconciliation.reconciles
    ? "TOTALS RECONCILED"
    : "REQUIRES REVIEW";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  const badgeW = doc.getTextWidth(statusText) + 7;
  const badgeX = pageWidth - marginX - badgeW;
  const badgeY = cursorY + 1.5;

  if (reconciliation.reconciles) {
    doc.setFillColor(...SURFACE_TINT);
    doc.setDrawColor(...BRAND_BLUE);
    doc.setTextColor(...BRAND_BLUE);
  } else {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(185, 28, 28);
    doc.setTextColor(185, 28, 28);
  }
  doc.setLineWidth(0.3);
  doc.rect(badgeX, badgeY, badgeW, 5.8, "FD");
  doc.text(statusText, badgeX + badgeW / 2, badgeY + 4, { align: "center" });

  cursorY += 12;
  doc.setDrawColor(...BRAND_BLUE);
  doc.setLineWidth(0.5);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 6;

  // Executive Summary KPI Strip (4 equal architectural cells)
  const kpiHeight = 20;
  const kpiGap = 3;
  const kpiWidth = (contentWidth - kpiGap * 3) / 4;

  const mainSpendText = `${formatPdfMoney(
    reconciliation.mainTotalAmount,
    reconciliation.mainCurrency
  )} ${reconciliation.mainCurrency}`;
  const foreignSubline =
    reconciliation.foreignTotals.length > 0
      ? `+ ${reconciliation.foreignTotals
          .map((ft) => `${formatPdfMoney(ft.totalAmount, ft.currency)} ${ft.currency}`)
          .join(", ")}`
      : "Single currency ledger";

  const kpis = [
    {
      label: "TOTAL SPEND",
      value: mainSpendText,
      sub: sanitizePdfText(foreignSubline),
    },
    {
      label: "RECEIPTS AUDITED",
      value: `${reconciliation.activeReceiptsCount} active`,
      sub: `${reconciliation.totalReceipts} total across ${reconciliation.totalPhotos} ${
        reconciliation.totalPhotos === 1 ? "photo" : "photos"
      }`,
    },
    {
      label: "MERCHANTS",
      value: `${merchantTiles.length}`,
      sub:
        merchantTiles.length > 0
          ? sanitizePdfText(`Top: ${merchantTiles[0].name}`)
          : "No merchants",
    },
    {
      label: "ITEMS TO CHECK",
      value: `${reconciliation.toCheckCount}`,
      sub:
        reconciliation.missingTaxInvoiceCount > 0
          ? `${reconciliation.missingTaxInvoiceCount} missing tax ID`
          : reconciliation.reconciles
          ? "Code-verified math"
          : sanitizePdfText(reconciliation.failureReason || "Review needed"),
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kpiWidth + kpiGap);
    doc.setFillColor(...SURFACE_TINT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.25);
    doc.rect(x, cursorY, kpiWidth, kpiHeight, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...BRAND_BLUE);
    doc.text(kpi.label, x + 2.8, cursorY + 5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(...INK_DARK);
    const clippedValue = doc.splitTextToSize(kpi.value, kpiWidth - 5.6)[0] || kpi.value;
    doc.text(clippedValue, x + 2.8, cursorY + 11.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(...INK_MUTED);
    const clippedSub = doc.splitTextToSize(kpi.sub, kpiWidth - 5.6)[0] || kpi.sub;
    doc.text(clippedSub, x + 2.8, cursorY + 16.8);
  });

  cursorY += kpiHeight + 8;

  // Section 1: Merchant Spend Breakdown
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...BRAND_BLUE);
  doc.text("1. MERCHANT DETAILS & SPEND BREAKDOWN", marginX, cursorY);
  cursorY += 2.5;

  const merchantBody = merchantTiles.map((tile) => [
    sanitizePdfText(tile.name),
    String(tile.receipts.length),
    tile.currency,
    formatPdfMoney(tile.totalAmount, tile.currency),
    tile.isForeign ? "Kept as printed" : `${tile.sharePercent.toFixed(1)}%`,
    tile.flaggedCount > 0 ? `${tile.flaggedCount} to check` : "Clear",
  ]);

  if (merchantBody.length === 0) {
    merchantBody.push(["No merchant entries", "0", reconciliation.mainCurrency, "-", "-", "-"]);
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [["Merchant", "Receipts", "Currency", "Total Spend", "% of Spend", "Review Status"]],
    body: merchantBody,
    foot: [
      [
        `Total (${reconciliation.mainCurrency})`,
        String(reconciliation.activeReceiptsCount),
        reconciliation.mainCurrency,
        formatPdfMoney(reconciliation.mainTotalAmount, reconciliation.mainCurrency),
        "100.0%",
        reconciliation.toCheckCount > 0
          ? `${reconciliation.toCheckCount} flagged`
          : "All clear",
      ],
    ],
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: { top: 2.2, right: 2.5, bottom: 2.2, left: 2.5 },
      textColor: INK_DARK,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: BRAND_BLUE,
      textColor: WHITE,
      fontStyle: "bold",
      fontSize: 8,
    },
    footStyles: {
      fillColor: SURFACE_TINT,
      textColor: INK_DARK,
      fontStyle: "bold",
      lineColor: BRAND_BLUE,
      lineWidth: 0.3,
    },
    alternateRowStyles: {
      fillColor: [251, 253, 255],
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "right", cellWidth: 18 },
      2: { halign: "center", cellWidth: 20 },
      3: { halign: "right", cellWidth: 28 },
      4: { halign: "right", cellWidth: 26 },
      5: { halign: "left", cellWidth: 28 },
    },
  });

  cursorY = getLastTableFinalY(doc, cursorY + 20) + 8;

  // Section 2: Category Spend Summary (only include categories with active receipts or spend)
  const categories: ReceiptCategory[] = [
    "Meals",
    "Travel",
    "Lodging",
    "Office",
    "Other",
  ];
  const categoryRows = categories
    .map((cat) => {
      const catReceipts = computedRows.filter(
        (r) => !r.excluded && r.category === cat
      );
      const cents = reconciliation.categoryTotalsCents[cat] || 0;
      const amount = fromMinorUnits(cents, reconciliation.mainCurrency);
      const share =
        reconciliation.mainTotalCents > 0
          ? (cents / reconciliation.mainTotalCents) * 100
          : 0;
      return { cat, count: catReceipts.length, cents, amount, share };
    })
    .filter((entry) => entry.count > 0 || entry.cents > 0);

  if (categoryRows.length > 0) {
    if (cursorY > pageHeight - 45) {
      doc.addPage();
      cursorY = 18;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...BRAND_BLUE);
    doc.text("2. SPEND BY CATEGORY", marginX, cursorY);
    cursorY += 2.5;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [["Category", "Active Receipts", "Total Spend", "% of Main Currency"]],
      body: categoryRows.map((entry) => [
        entry.cat,
        String(entry.count),
        formatPdfMoney(entry.amount, reconciliation.mainCurrency),
        `${entry.share.toFixed(1)}%`,
      ]),
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 8.5,
        cellPadding: { top: 2, right: 2.5, bottom: 2, left: 2.5 },
        textColor: INK_DARK,
        lineColor: BORDER_LIGHT,
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: SURFACE_TINT,
        textColor: BRAND_BLUE,
        fontStyle: "bold",
        fontSize: 8,
        lineColor: BRAND_BLUE,
        lineWidth: 0.25,
      },
      columnStyles: {
        0: { cellWidth: "auto" },
        1: { halign: "right", cellWidth: 32 },
        2: { halign: "right", cellWidth: 36 },
        3: { halign: "right", cellWidth: 36 },
      },
    });

    cursorY = getLastTableFinalY(doc, cursorY + 20) + 8;
  }

  // Section 3: Full Itemized Receipt Ledger (including notes)
  if (cursorY > pageHeight - 45) {
    doc.addPage();
    cursorY = 18;
  }

  const ledgerSectionNum = categoryRows.length > 0 ? "3" : "2";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...BRAND_BLUE);
  doc.text(`${ledgerSectionNum}. ITEMIZED RECEIPT LEDGER`, marginX, cursorY);
  cursorY += 2.5;

  const ledgerBody = computedRows.map((r) => {
    const merchantDisplay = sanitizePdfText(normalizeMerchantName(r.merchant));
    const dateDisplay = sanitizePdfText(formatDisplayDate(r.date));
    const costCenter = sanitizePdfText(
      r.cost_center && r.cost_center !== "Unassigned"
        ? r.cost_center
        : r.source_meta?.costCenter && r.source_meta.costCenter !== "Unassigned"
        ? r.source_meta.costCenter
        : "-"
    );

    const statusParts: string[] = [];
    if (r.excluded) statusParts.push("EXCLUDED");
    else if (r.checked) statusParts.push("Checked");
    else if (r.primary_flag_label) statusParts.push(r.primary_flag_label);
    else statusParts.push("OK");

    if (r.tax_id_or_vat && r.tax_id_or_vat.trim()) {
      statusParts.push(`Tax ID: ${r.tax_id_or_vat.trim()}`);
    }
    if (r.converted_main_total !== null && r.user_conversion_date) {
      statusParts.push(
        `Conv: ${formatCurrencyAmount(
          r.converted_main_total,
          reconciliation.mainCurrency
        )} (${r.user_conversion_date})`
      );
    }

    const totalText = formatPdfMoney(
      r.code_calculated_total,
      r.effective_currency
    );

    return [
      String(r.row),
      dateDisplay,
      merchantDisplay,
      r.category,
      costCenter,
      r.handwritten_tip !== null && r.handwritten_tip > 0
        ? formatPdfMoney(r.handwritten_tip, r.effective_currency)
        : "-",
      r.tax !== null ? formatPdfMoney(r.tax, r.effective_currency) : "-",
      r.excluded ? `(${totalText})` : totalText,
      sanitizePdfText(statusParts.join(" | ")),
      sanitizePdfText(r.notes?.trim() || "-"),
    ];
  });

  if (ledgerBody.length === 0) {
    ledgerBody.push(["-", "-", "No receipts recorded", "-", "-", "-", "-", "-", "-", "-"]);
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [
      [
        "#",
        "Date",
        "Merchant",
        "Category",
        "Cost Ctr",
        "Tip",
        "Tax",
        "Total",
        "Status / Audit",
        "Notes",
      ],
    ],
    body: ledgerBody,
    foot: [
      [
        "",
        "",
        `Grand Total (${reconciliation.mainCurrency})`,
        "",
        "",
        "",
        "",
        formatPdfMoney(reconciliation.mainTotalAmount, reconciliation.mainCurrency),
        reconciliation.foreignTotals.length > 0
          ? sanitizePdfText(
              `Foreign: ${reconciliation.foreignTotals
                .map((ft) => `${formatCurrencyAmount(ft.totalAmount, ft.currency)} ${ft.currency}`)
                .join(", ")}`
            )
          : `${reconciliation.activeReceiptsCount} active receipts`,
        "",
      ],
    ],
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 7.4,
      cellPadding: { top: 2, right: 1.8, bottom: 2, left: 1.8 },
      textColor: INK_DARK,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
      overflow: "linebreak",
      valign: "top",
    },
    headStyles: {
      fillColor: BRAND_BLUE,
      textColor: WHITE,
      fontStyle: "bold",
      fontSize: 7.3,
    },
    footStyles: {
      fillColor: SURFACE_TINT,
      textColor: INK_DARK,
      fontStyle: "bold",
      lineColor: BRAND_BLUE,
      lineWidth: 0.3,
      fontSize: 7.6,
    },
    alternateRowStyles: {
      fillColor: [251, 253, 255],
    },
    didParseCell: (data) => {
      if (data.section === "body") {
        const rowObj = computedRows[data.row.index];
        if (rowObj?.excluded) {
          data.cell.styles.textColor = [140, 150, 165];
        }
      }
    },
    columnStyles: {
      0: { halign: "right", cellWidth: 7 },
      1: { cellWidth: 17 },
      2: { cellWidth: 27 },
      3: { cellWidth: 15 },
      4: { cellWidth: 16 },
      5: { halign: "right", cellWidth: 13 },
      6: { halign: "right", cellWidth: 13 },
      7: { halign: "right", cellWidth: 18, fontStyle: "bold" },
      8: { cellWidth: 26 },
      9: { cellWidth: 30 },
    },
  });

  // Stamp clean repeating footer + page numbers across every page
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    const footerY = pageHeight - 9;
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 3.5, pageWidth - marginX, footerY - 3.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...INK_MUTED);
    doc.text(
      "Shoebox Spend Audit - Categories are suggestions, not tax advice. Currencies kept as printed.",
      marginX,
      footerY
    );
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      pageWidth - marginX,
      footerY,
      { align: "right" }
    );
  }

  doc.save(`shoebox-ledger-report-${dateStamp}.pdf`);
}
