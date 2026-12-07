import { calculateInvoiceTotals } from './financeEngine';
import { buildSafeCsv } from './securityAndExport';
import type {
  BudgetDatabase,
  Category,
  Client,
  Invoice,
  ReceivedInvoice,
  Transaction,
} from './types';

export interface XeroAccountMapping {
  categoryId: string;
  categoryName: string;
  categoryType: 'income' | 'expense';
  xeroCode: string;
  xeroAccountName: string;
  xeroTaxType: string;
}

export type XeroExportKind = 'bank_statement' | 'sales_invoices' | 'bills' | 'chart_of_accounts';

export interface XeroExportBundle {
  kind: XeroExportKind;
  fileName: string;
  headers: string[];
  rows: (string | number)[][];
  csv: string;
}

const DEFAULT_CATEGORY_CODE_MAP: Record<
  string,
  { code: string; name: string; taxType: string }
> = {
  cat_salary: { code: '200', name: 'Salary & Payroll Income', taxType: 'Tax Exempt' },
  cat_retainer: { code: '205', name: 'Consulting & Retainer Revenue', taxType: 'Tax on Sales' },
  cat_dividends: { code: '270', name: 'Interest & Dividend Income', taxType: 'Tax Exempt' },
  cat_housing: { code: '469', name: 'Rent & Studio Lease', taxType: 'Tax Exempt' },
  cat_groceries: { code: '420', name: 'Meals & Provisions', taxType: 'Tax on Purchases' },
  cat_utilities: { code: '445', name: 'Utilities & Telecommunications', taxType: 'Tax on Purchases' },
  cat_software: { code: '489', name: 'Software & Cloud Subscriptions', taxType: 'Tax on Purchases' },
  cat_transport: { code: '449', name: 'Travel & Transit', taxType: 'Tax on Purchases' },
  cat_health: { code: '433', name: 'Insurance & Healthcare', taxType: 'Tax Exempt' },
  cat_office: { code: '461', name: 'Office Operations & Supplies', taxType: 'Tax on Purchases' },
};

export function createDefaultXeroMappings(categories: Category[]): XeroAccountMapping[] {
  return categories.map((cat, idx) => {
    const preset = DEFAULT_CATEGORY_CODE_MAP[cat.id];
    const fallbackCode = cat.type === 'income' ? String(210 + idx) : String(410 + idx);
    return {
      categoryId: cat.id,
      categoryName: cat.name,
      categoryType: cat.type,
      xeroCode: preset?.code ?? fallbackCode,
      xeroAccountName: preset?.name ?? cat.name,
      xeroTaxType:
        preset?.taxType ?? (cat.type === 'income' ? 'Tax on Sales' : 'Tax on Purchases'),
    };
  });
}

export function buildXeroBankStatementCsv(
  transactions: Transaction[],
  db: Pick<BudgetDatabase, 'accounts' | 'categories' | 'tags'>,
  mappings: XeroAccountMapping[],
  dateSlug = new Date().toISOString().slice(0, 10)
): XeroExportBundle {
  const accMap = new Map(db.accounts.map((a) => [a.id, a.name]));
  const mapByCat = new Map(mappings.map((m) => [m.categoryId, m]));
  const tagMap = new Map(db.tags.map((t) => [t.id, t.name]));

  const headers = [
    '*Date',
    '*Amount',
    'Payee',
    'Description',
    'Reference',
    'Check Number',
    'Account Code',
    'Bank Account',
  ];

  const rows: (string | number)[][] = [...transactions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((tx) => {
      const mapping = mapByCat.get(tx.categoryId);
      const signedAmount = tx.type === 'expense' ? -Math.abs(tx.amount) : Math.abs(tx.amount);
      const tagLabels = tx.tagIds
        .map((id) => tagMap.get(id))
        .filter(Boolean)
        .join(', ');
      const fullDescription = [tx.description, tagLabels ? `[${tagLabels}]` : '']
        .filter(Boolean)
        .join(' ');
      return [
        tx.date,
        Number(signedAmount.toFixed(2)),
        accMap.get(tx.accountId) ?? 'Operating Account',
        fullDescription,
        tx.reconciled ? `RECON-${tx.id.slice(-6).toUpperCase()}` : tx.id.toUpperCase(),
        '',
        mapping?.xeroCode ?? (tx.type === 'income' ? '200' : '429'),
        accMap.get(tx.accountId) ?? 'Primary',
      ];
    });

  return {
    kind: 'bank_statement',
    fileName: `xero_bank_statement_${dateSlug}.csv`,
    headers,
    rows,
    csv: buildSafeCsv(headers, rows),
  };
}

export function buildXeroSalesInvoicesCsv(
  invoices: Invoice[],
  clients: Client[],
  revenueAccountCode = '205',
  dateSlug = new Date().toISOString().slice(0, 10)
): XeroExportBundle {
  const clientMap = new Map(clients.map((c) => [c.id, c]));

  const headers = [
    '*ContactName',
    'EmailAddress',
    'POAddressLine1',
    '*InvoiceNumber',
    'Reference',
    '*InvoiceDate',
    '*DueDate',
    'InventoryItemCode',
    '*Description',
    '*Quantity',
    '*UnitAmount',
    '*AccountCode',
    '*TaxType',
    'TaxAmount',
    'Currency',
  ];

  const rows: (string | number)[][] = [];
  for (const inv of invoices) {
    const client = clientMap.get(inv.clientId);
    const items = inv.items.length > 0 ? inv.items : [{ id: 'empty', description: 'Services Rendered', quantity: 1, unitPrice: 0 }];
    for (const item of items) {
      const lineRate =
        typeof item.taxRate === 'number' && Number.isFinite(item.taxRate)
          ? item.taxRate
          : inv.taxRate;
      const lineSubtotal = item.quantity * item.unitPrice;
      const lineTax = Math.round(lineSubtotal * (Math.max(0, lineRate) / 100) * 100) / 100;
      rows.push([
        client?.name ?? 'Unknown Client',
        client?.email ?? '',
        client?.address ?? '',
        inv.invoiceNumber,
        inv.poNumber ?? inv.status.toUpperCase(),
        inv.issueDate,
        inv.dueDate,
        item.inventoryItemId ?? '',
        item.description,
        item.quantity,
        Number(item.unitPrice.toFixed(2)),
        revenueAccountCode,
        lineRate > 0 ? 'Tax on Sales' : 'Tax Exempt',
        Number(lineTax.toFixed(2)),
        inv.currency || 'USD',
      ]);
    }
  }

  return {
    kind: 'sales_invoices',
    fileName: `xero_sales_invoices_${dateSlug}.csv`,
    headers,
    rows,
    csv: buildSafeCsv(headers, rows),
  };
}

export function buildXeroBillsCsv(
  receivedInvoices: ReceivedInvoice[],
  mappings: XeroAccountMapping[],
  dateSlug = new Date().toISOString().slice(0, 10)
): XeroExportBundle {
  const mapByCat = new Map(mappings.map((m) => [m.categoryId, m]));

  const headers = [
    '*ContactName',
    '*InvoiceNumber',
    '*InvoiceDate',
    '*DueDate',
    '*Description',
    '*Quantity',
    '*UnitAmount',
    '*AccountCode',
    '*TaxType',
    'TaxAmount',
    'Currency',
  ];

  const rows: (string | number)[][] = receivedInvoices.map((bill) => {
    const mapping = mapByCat.get(bill.categoryId);
    return [
      bill.vendorName,
      bill.invoiceNumber,
      bill.issueDate,
      bill.dueDate,
      bill.notes || `Vendor Bill ${bill.invoiceNumber}`,
      1,
      Number(bill.amount.toFixed(2)),
      mapping?.xeroCode ?? '429',
      bill.taxAmount > 0 ? 'Tax on Purchases' : 'Tax Exempt',
      Number((bill.taxAmount ?? 0).toFixed(2)),
      bill.currency || 'USD',
    ];
  });

  return {
    kind: 'bills',
    fileName: `xero_bills_payables_${dateSlug}.csv`,
    headers,
    rows,
    csv: buildSafeCsv(headers, rows),
  };
}

export function buildXeroChartOfAccountsCsv(
  mappings: XeroAccountMapping[],
  dateSlug = new Date().toISOString().slice(0, 10)
): XeroExportBundle {
  const headers = ['*Code', '*Name', '*Type', '*Tax Code', 'Description'];
  const rows: (string | number)[][] = mappings.map((m) => [
    m.xeroCode,
    m.xeroAccountName,
    m.categoryType === 'income' ? 'Revenue' : 'Expense',
    m.xeroTaxType,
    `Mapped from Budget App category "${m.categoryName}"`,
  ]);

  return {
    kind: 'chart_of_accounts',
    fileName: `xero_chart_of_accounts_${dateSlug}.csv`,
    headers,
    rows,
    csv: buildSafeCsv(headers, rows),
  };
}

export interface AccountantAuditSummary {
  totalActualIncome: number;
  totalActualExpense: number;
  netOperatingIncome: number;
  reconciledCount: number;
  unreconciledCount: number;
  reconciledPct: number;
  accountsReceivableOpen: number;
  accountsPayableOpen: number;
  salesTaxCollected: number;
  inputTaxPaid: number;
}

export function calculateAccountantAuditSummary(db: BudgetDatabase): AccountantAuditSummary {
  const actuals = db.transactions.filter((t) => t.status === 'actual');
  let totalActualIncome = 0;
  let totalActualExpense = 0;
  let reconciledCount = 0;

  for (const tx of actuals) {
    if (tx.type === 'income') totalActualIncome += tx.amount;
    else totalActualExpense += tx.amount;
    if (tx.reconciled) reconciledCount++;
  }

  let accountsReceivableOpen = 0;
  let salesTaxCollected = 0;
  for (const inv of db.invoices) {
    if (inv.status === 'draft') continue;
    const totals = calculateInvoiceTotals(inv);
    accountsReceivableOpen += totals.balanceDue;
    if (totals.paidAmount > 0 && totals.total > 0) {
      const paidShare = Math.min(1, totals.paidAmount / totals.total);
      salesTaxCollected += totals.taxAmount * paidShare;
    }
  }

  let accountsPayableOpen = 0;
  let inputTaxPaid = 0;
  for (const bill of db.receivedInvoices) {
    if (!bill.paid) {
      accountsPayableOpen += bill.amount + (bill.taxAmount ?? 0);
    } else {
      inputTaxPaid += bill.taxAmount ?? 0;
    }
  }

  const unreconciledCount = Math.max(0, actuals.length - reconciledCount);
  const reconciledPct =
    actuals.length > 0 ? Math.round((reconciledCount / actuals.length) * 1000) / 10 : 100;

  return {
    totalActualIncome: Math.round(totalActualIncome * 100) / 100,
    totalActualExpense: Math.round(totalActualExpense * 100) / 100,
    netOperatingIncome: Math.round((totalActualIncome - totalActualExpense) * 100) / 100,
    reconciledCount,
    unreconciledCount,
    reconciledPct,
    accountsReceivableOpen: Math.round(accountsReceivableOpen * 100) / 100,
    accountsPayableOpen: Math.round(accountsPayableOpen * 100) / 100,
    salesTaxCollected: Math.round(salesTaxCollected * 100) / 100,
    inputTaxPaid: Math.round(inputTaxPaid * 100) / 100,
  };
}
