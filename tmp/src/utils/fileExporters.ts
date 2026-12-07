import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import type {
  BudgetDatabase,
  Client,
  CompanyProfile,
  Invoice,
  PayrollRun,
  Payslip,
  Transaction,
} from '../domain/types';
import { buildSafeCsv, sanitizeFileName } from '../domain/securityAndExport';
import { calculateBudgetSummary, calculateInvoiceTotals, formatMoney } from '../domain/financeEngine';
import { formatPayrollPeriodLabel, getTaxScheduleShortLabel } from '../domain/payroll';

function triggerDownload(blob: Blob, rawFileName: string) {
  const safeName = sanitizeFileName(rawFileName);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportTransactionsCsv(
  transactions: Transaction[],
  db: BudgetDatabase,
  fileName: string
) {
  const catMap = new Map(db.categories.map((c) => [c.id, c.name]));
  const accMap = new Map(db.accounts.map((a) => [a.id, a.name]));
  const tagMap = new Map(db.tags.map((t) => [t.id, t.name]));

  const headers = [
    'Date',
    'Description',
    'Type',
    'Status',
    'Category',
    'Account',
    'Amount',
    'Reconciled',
    'Tags',
    'Notes',
  ];

  const rows = transactions.map((tx) => [
    tx.date,
    tx.description,
    tx.type,
    tx.status,
    catMap.get(tx.categoryId) ?? 'Uncategorized',
    accMap.get(tx.accountId) ?? 'Primary',
    tx.type === 'expense' ? -tx.amount : tx.amount,
    tx.reconciled ? 'Yes' : 'No',
    tx.tagIds.map((id) => tagMap.get(id)).filter(Boolean).join('; '),
    tx.notes ?? '',
  ]);

  const csv = buildSafeCsv(headers, rows);
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), fileName);
}

export function exportTransactionsExcel(
  transactions: Transaction[],
  db: BudgetDatabase,
  fileName: string,
  currency: string
) {
  const catMap = new Map(db.categories.map((c) => [c.id, c.name]));
  const accMap = new Map(db.accounts.map((a) => [a.id, a.name]));
  const summary = calculateBudgetSummary(transactions);

  const ledgerData = transactions.map((tx) => ({
    Date: tx.date,
    Description: tx.description,
    Type: tx.type,
    Status: tx.status,
    Category: catMap.get(tx.categoryId) ?? 'Uncategorized',
    Account: accMap.get(tx.accountId) ?? 'Primary',
    Amount: tx.type === 'expense' ? -tx.amount : tx.amount,
    Reconciled: tx.reconciled ? 'Yes' : 'No',
  }));

  const summaryData = [
    { Metric: 'Actual Income', Value: formatMoney(summary.actualIncome, currency) },
    { Metric: 'Actual Expenses', Value: formatMoney(summary.actualExpense, currency) },
    { Metric: 'Actual Net Balance', Value: formatMoney(summary.actualNet, currency) },
    { Metric: 'Potential Income', Value: formatMoney(summary.potentialIncome, currency) },
    { Metric: 'Potential Expenses', Value: formatMoney(summary.potentialExpense, currency) },
    { Metric: 'Projected Net Balance', Value: formatMoney(summary.projectedNet, currency) },
    { Metric: 'Savings Rate', Value: `${summary.savingsRate.toFixed(1)}%` },
  ];

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(summaryData);
  const wsLedger = XLSX.utils.json_to_sheet(ledgerData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');
  XLSX.utils.book_append_sheet(wb, wsLedger, 'Transactions');

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownload(
    new Blob([arrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    fileName
  );
}

export function exportLedgerPdf(
  transactions: Transaction[],
  db: BudgetDatabase,
  title: string,
  fileName: string,
  currency: string
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const catMap = new Map(db.categories.map((c) => [c.id, c.name]));
  const summary = calculateBudgetSummary(transactions);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Budget App -- Financial Ledger Report', 40, 50);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`${title}  ·  Generated ${new Date().toISOString().slice(0, 10)}`, 40, 68);

  doc.setTextColor(15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Actual Income: ${formatMoney(summary.actualIncome, currency)}`, 40, 100);
  doc.text(`Actual Expense: ${formatMoney(summary.actualExpense, currency)}`, 220, 100);
  doc.text(`Net Balance: ${formatMoney(summary.actualNet, currency)}`, 400, 100);

  doc.setDrawColor(210);
  doc.line(40, 114, 555, 114);

  let y = 136;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Date', 40, y);
  doc.text('Description', 110, y);
  doc.text('Category', 310, y);
  doc.text('Status', 420, y);
  doc.text('Amount', 550, y, { align: 'right' });

  y += 14;
  doc.setFont('helvetica', 'normal');
  for (const tx of transactions.slice(0, 45)) {
    if (y > 780) {
      doc.addPage();
      y = 50;
    }
    doc.text(tx.date, 40, y);
    doc.text(tx.description.slice(0, 34), 110, y);
    doc.text((catMap.get(tx.categoryId) ?? 'Other').slice(0, 18), 310, y);
    doc.text(tx.status, 420, y);
    const signed = tx.type === 'expense' ? -tx.amount : tx.amount;
    doc.text(formatMoney(signed, currency), 550, y, { align: 'right' });
    y += 16;
  }

  doc.save(sanitizeFileName(fileName, 'ledger_report.pdf'));
}

export function exportInvoicePdf(
  invoice: Invoice,
  client: Client | undefined,
  company: CompanyProfile
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const totals = calculateInvoiceTotals(invoice);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(company.companyName, 40, 56);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(90);
  doc.text(company.address, 40, 74);
  doc.text(`${company.email} · ${company.phone} · ${company.taxId}`, 40, 88);

  doc.setTextColor(15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`INVOICE ${invoice.invoiceNumber}`, 555, 56, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Issue Date: ${invoice.issueDate}`, 555, 74, { align: 'right' });
  doc.text(`Due Date: ${invoice.dueDate}`, 555, 88, { align: 'right' });
  doc.text(`Status: ${invoice.status.replace('_', ' ').toUpperCase()}`, 555, 102, { align: 'right' });

  doc.setDrawColor(220);
  doc.line(40, 120, 555, 120);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Bill To:', 40, 142);
  doc.setFont('helvetica', 'normal');
  doc.text(client?.name ?? 'Client', 40, 158);
  if (client?.contactName) doc.text(`Attn: ${client.contactName}`, 40, 172);
  if (client?.address) doc.text(client.address, 40, 186);
  if (client?.email) doc.text(client.email, 40, 200);

  let y = 236;
  doc.setFillColor(245, 247, 250);
  doc.rect(40, y - 14, 515, 22, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Description', 48, y);
  doc.text('Qty', 340, y, { align: 'right' });
  doc.text('Unit Price', 445, y, { align: 'right' });
  doc.text('Line Total', 548, y, { align: 'right' });

  y += 22;
  doc.setFont('helvetica', 'normal');
  for (const item of invoice.items) {
    doc.text(item.description, 48, y);
    doc.text(String(item.quantity), 340, y, { align: 'right' });
    doc.text(formatMoney(item.unitPrice, invoice.currency), 445, y, { align: 'right' });
    doc.text(formatMoney(item.quantity * item.unitPrice, invoice.currency), 548, y, { align: 'right' });
    y += 20;
  }

  y += 16;
  doc.line(340, y, 555, y);
  y += 20;
  doc.text('Subtotal', 360, y);
  doc.text(formatMoney(totals.subtotal, invoice.currency), 548, y, { align: 'right' });
  y += 18;
  doc.text(`Tax (${invoice.taxRate}%)`, 360, y);
  doc.text(formatMoney(totals.taxAmount, invoice.currency), 548, y, { align: 'right' });
  y += 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Total Due', 360, y);
  doc.text(formatMoney(totals.total, invoice.currency), 548, y, { align: 'right' });
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Amount Paid', 360, y);
  doc.text(formatMoney(totals.paidAmount, invoice.currency), 548, y, { align: 'right' });
  y += 18;
  doc.setFont('helvetica', 'bold');
  doc.text('Balance Remaining', 360, y);
  doc.text(formatMoney(totals.balanceDue, invoice.currency), 548, y, { align: 'right' });

  y += 40;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(`Payment Details: ${company.bankDetails}`, 40, y);
  if (invoice.notes) {
    doc.text(`Notes: ${invoice.notes}`, 40, y + 16);
  }

  doc.save(sanitizeFileName(`${invoice.invoiceNumber}.pdf`, 'invoice.pdf'));
}

export interface PaymentReceiptExportInput {
  receiptNumber: string;
  status: 'completed' | 'pending';
  date: string;
  dueDate: string;
  amount: number;
  currency: string;
  method: string;
  reference: string;
  notes: string;
  invoiceNumber: string;
  client: Client | undefined;
  company: CompanyProfile;
  remainingBalance: number;
}

export function exportPaymentReceiptPdf(input: PaymentReceiptExportInput) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text(input.company.companyName, 40, 56);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(90);
  doc.text(input.company.address, 40, 74);
  doc.text(`${input.company.email} · ${input.company.phone} · ${input.company.taxId}`, 40, 88);

  doc.setTextColor(15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(
    input.status === 'completed' ? 'OFFICIAL PAYMENT RECEIPT' : 'PENDING PAYMENT STATEMENT',
    555,
    56,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Receipt #: ${input.receiptNumber}`, 555, 74, { align: 'right' });
  doc.text(`Status: ${input.status.toUpperCase()}`, 555, 88, { align: 'right' });
  doc.text(`Date: ${input.date}`, 555, 102, { align: 'right' });

  doc.setDrawColor(220);
  doc.line(40, 122, 555, 122);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Issued To:', 40, 144);
  doc.setFont('helvetica', 'normal');
  doc.text(input.client?.name ?? 'Customer', 40, 160);
  if (input.client?.contactName) doc.text(`Attn: ${input.client.contactName}`, 40, 174);
  if (input.client?.email) doc.text(input.client.email, 40, 188);
  if (input.client?.address) doc.text(input.client.address, 40, 202);

  let y = 238;
  doc.setFillColor(245, 247, 250);
  doc.rect(40, y - 14, 515, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Transaction Details', 48, y + 2);
  doc.text('Amount', 548, y + 2, { align: 'right' });

  y += 28;
  doc.setFont('helvetica', 'normal');
  const lines: [string, string][] = [
    ['Related Invoice', input.invoiceNumber],
    ['Payment Method', input.method],
    ['Reference ID', input.reference],
    ['Due Date', input.dueDate],
    ['Payment Status', input.status === 'completed' ? 'Completed / Settled' : 'Pending Settlement'],
  ];

  for (const [label, val] of lines) {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 48, y);
    doc.setFont('helvetica', 'normal');
    doc.text(val, 210, y);
    y += 20;
  }

  y += 10;
  doc.line(40, y, 555, y);
  y += 24;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    input.status === 'completed' ? 'Amount Paid' : 'Pending Amount Due',
    48,
    y
  );
  doc.text(formatMoney(input.amount, input.currency), 548, y, { align: 'right' });

  y += 22;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Remaining Invoice Balance', 48, y);
  doc.text(formatMoney(input.remainingBalance, input.currency), 548, y, { align: 'right' });

  if (input.notes) {
    y += 32;
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(`Notes: ${input.notes}`, 40, y);
  }

  doc.save(sanitizeFileName(`${input.receiptNumber}.pdf`, 'payment_receipt.pdf'));
}

export function exportCsvTextFile(csvContent: string, fileName: string) {
  triggerDownload(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }), fileName);
}

export function downloadBackupFile(jsonContent: string, fileName = 'budget_db_v29_backup.json') {
  triggerDownload(new Blob([jsonContent], { type: 'application/json;charset=utf-8;' }), fileName);
}

/**
 * Triggers the browser's native print-to-PDF dialog using CSS @media print styles.
 * Temporarily sets document.title to the invoice identifier so Save-as-PDF suggests a clean filename.
 */
export function printInvoiceToPdf(invoiceLabel?: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const previousTitle = document.title;
  const cleanLabel = invoiceLabel?.trim();
  if (cleanLabel) {
    document.title = `${cleanLabel} -- Invoice`;
  }

  let restored = false;
  const restoreTitle = () => {
    if (restored) return;
    restored = true;
    document.title = previousTitle;
    window.removeEventListener('afterprint', restoreTitle);
  };

  window.addEventListener('afterprint', restoreTitle);
  window.print();
  // Fallback restore for headless/non-blocking print dialogs
  window.setTimeout(restoreTitle, 1000);
}

function renderPayslipPageOnDoc(doc: jsPDF, payslip: Payslip, company: CompanyProfile) {
  const cur = payslip.currency;
  const emp = payslip.employeeSnapshot;

  // Company Header
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(company.companyName, 40, 52);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 100, 115);
  doc.text(company.address, 40, 68);
  doc.text(`${company.email} · ${company.phone} · ${company.taxId}`, 40, 81);

  // Payslip Title & Meta
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('OFFICIAL PAYSLIP', 555, 52, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Payslip #: ${payslip.payslipNumber}`, 555, 68, { align: 'right' });
  doc.text(`Pay Period: ${formatPayrollPeriodLabel(payslip.periodMonth)}`, 555, 81, {
    align: 'right',
  });
  doc.text(`Pay Date: ${payslip.payDate}`, 555, 94, { align: 'right' });

  doc.setDrawColor(215, 222, 232);
  doc.line(40, 110, 555, 110);

  // Employee & Disbursement Block
  doc.setFillColor(246, 248, 252);
  doc.rect(40, 122, 515, 68, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`${emp.fullName} (${emp.employeeCode})`, 52, 140);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${emp.roleTitle} · ${emp.department}`, 52, 154);
  doc.text(
    `Schedule: ${getTaxScheduleShortLabel(emp.taxSchedule)}${
      emp.taxReferenceNumber ? ` · Tax Ref: ${emp.taxReferenceNumber}` : ''
    }`,
    52,
    168
  );
  doc.text(
    `Hours: ${payslip.hoursWorked}h regular${
      payslip.overtimeHours > 0 ? ` + ${payslip.overtimeHours}h overtime (${payslip.overtimeMultiplier}x)` : ''
    }`,
    52,
    181
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Disbursement Account', 543, 140, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`${emp.paymentMethod}`, 543, 154, { align: 'right' });
  doc.text(`${emp.bankName} ·•••${emp.bankAccountLast4}`, 543, 168, { align: 'right' });
  doc.text(emp.email, 543, 181, { align: 'right' });

  // Side-by-side Earnings & Deductions Headers
  let y = 216;
  doc.setFillColor(235, 240, 248);
  doc.rect(40, y - 13, 250, 20, 'F');
  doc.rect(305, y - 13, 250, 20, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Earnings', 48, y);
  doc.text('Amount', 282, y, { align: 'right' });
  doc.text('Tax & Deductions', 313, y);
  doc.text('Amount', 547, y, { align: 'right' });

  const earningRows: [string, number][] = [
    [
      emp.payBasis === 'hourly' ? `Base Pay (${payslip.hoursWorked}h)` : 'Basic Monthly Salary',
      payslip.basePay,
    ],
  ];
  if (payslip.overtimePay > 0) {
    earningRows.push([`Overtime (${payslip.overtimeHours}h @ ${payslip.overtimeMultiplier}x)`, payslip.overtimePay]);
  }
  if (payslip.bonusPay > 0) {
    earningRows.push(['Performance / Milestone Bonus', payslip.bonusPay]);
  }
  if (payslip.allowances > 0) {
    earningRows.push(['Taxable Allowances & Stipends', payslip.allowances]);
  }
  if (payslip.reimbursements > 0) {
    earningRows.push(['Expense Reimbursements (Non-Taxable)', payslip.reimbursements]);
  }

  const deductionRows: [string, number][] = [
    ['Income Tax Withholding (PAYE)', payslip.incomeTaxPaye],
    ['Employee Statutory Social Levy', payslip.employeeSocialLevy],
  ];
  if (payslip.pensionDeduction > 0) {
    deductionRows.push(['Pre-Tax Retirement / Pension', payslip.pensionDeduction]);
  }
  if (payslip.medicalOrBenefitsDeduction > 0) {
    deductionRows.push(['Medical & Healthcare Benefits', payslip.medicalOrBenefitsDeduction]);
  }
  if (payslip.otherDeductions > 0) {
    deductionRows.push(['Other Authorized Deductions', payslip.otherDeductions]);
  }

  const maxRows = Math.max(earningRows.length, deductionRows.length);
  y += 22;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  for (let i = 0; i < maxRows; i++) {
    const eRow = earningRows[i];
    const dRow = deductionRows[i];
    if (eRow) {
      doc.setTextColor(51, 65, 85);
      doc.text(eRow[0], 48, y);
      doc.setTextColor(15, 23, 42);
      doc.text(formatMoney(eRow[1], cur), 282, y, { align: 'right' });
    }
    if (dRow) {
      doc.setTextColor(51, 65, 85);
      doc.text(dRow[0], 313, y);
      doc.setTextColor(15, 23, 42);
      doc.text(formatMoney(dRow[1], cur), 547, y, { align: 'right' });
    }
    y += 18;
  }

  y += 6;
  doc.setDrawColor(203, 213, 225);
  doc.line(40, y, 290, y);
  doc.line(305, y, 555, y);
  y += 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Total Gross Earnings', 48, y);
  doc.text(formatMoney(payslip.totalGrossEarnings, cur), 282, y, { align: 'right' });
  doc.text('Total Deductions', 313, y);
  doc.text(formatMoney(payslip.totalDeductions, cur), 547, y, { align: 'right' });

  // Net Pay Highlight Box
  y += 26;
  doc.setFillColor(218, 226, 255);
  doc.rect(40, y, 515, 44, 'F');
  doc.setTextColor(0, 24, 73);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('NET TAKE-HOME PAY', 54, y + 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Effective statutory rate: ${payslip.effectiveTaxRatePct.toFixed(1)}% · Disbursed via ${emp.paymentMethod}`,
    54,
    y + 33
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(formatMoney(payslip.netPay, cur), 541, y + 27, { align: 'right' });

  // Employer Contributions & YTD Strip
  y += 64;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Employer Statutory Contributions & Year-to-Date (YTD) Summary', 40, y);

  y += 14;
  doc.setDrawColor(215, 222, 232);
  doc.line(40, y, 555, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Employer Levies (SDL/NI/FICA): ${formatMoney(payslip.employerSocialLevies, cur)}`, 40, y);
  doc.text(`Total Employer Cost: ${formatMoney(payslip.totalEmployerCost, cur)}`, 305, y);

  y += 18;
  doc.text(`YTD Gross Earnings: ${formatMoney(payslip.ytdGross, cur)}`, 40, y);
  doc.text(`YTD Statutory Tax: ${formatMoney(payslip.ytdTax, cur)}`, 220, y);
  doc.text(`YTD Net Pay: ${formatMoney(payslip.ytdNet, cur)}`, 400, y);

  if (payslip.notes) {
    y += 28;
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Remarks: ${payslip.notes}`, 40, y);
  }
}

export function exportPayslipPdf(payslip: Payslip, company: CompanyProfile): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  renderPayslipPageOnDoc(doc, payslip, company);
  const empSlug = payslip.employeeSnapshot.fullName.replace(/\s+/g, '_');
  doc.save(sanitizeFileName(`${payslip.payslipNumber}_${empSlug}.pdf`, 'payslip.pdf'));
}

export function exportPayrollRunBatchPayslipsPdf(run: PayrollRun, company: CompanyProfile): void {
  if (run.payslips.length === 0) return;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  run.payslips.forEach((slip, idx) => {
    if (idx > 0) {
      doc.addPage();
    }
    renderPayslipPageOnDoc(doc, slip, company);
  });
  doc.save(sanitizeFileName(`${run.runNumber}_All_Payslips.pdf`, 'payroll_payslips.pdf'));
}

export function printPayslipToPdf(payslipLabel?: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const previousTitle = document.title;
  const cleanLabel = payslipLabel?.trim();
  if (cleanLabel) {
    document.title = `${cleanLabel} -- Payslip`;
  }

  let restored = false;
  const restoreTitle = () => {
    if (restored) return;
    restored = true;
    document.title = previousTitle;
    window.removeEventListener('afterprint', restoreTitle);
  };

  window.addEventListener('afterprint', restoreTitle);
  window.print();
  window.setTimeout(restoreTitle, 1000);
}

