import type { InventoryItem, InventoryItemType, InvoiceItem } from './types';

export const BULK_TAX_PRESETS = [0, 5, 7.5, 8.25, 10, 15, 20] as const;

export const INVENTORY_UNITS = [
  'hr',
  'unit',
  'project',
  'month',
  'sprint',
  'license',
  'day',
] as const;

export function clampTaxRate(rate: number): number {
  if (!Number.isFinite(rate) || rate < 0) return 0;
  if (rate > 100) return 100;
  return Math.round(rate * 100) / 100;
}

export function createSeedInventoryItems(): InventoryItem[] {
  return [
    {
      id: 'inv_item_arch',
      sku: 'SRV-ARCH-01',
      name: 'Technical Architecture Advisory',
      description: 'Senior cloud & distributed systems architecture consulting per hour',
      unitPrice: 185,
      unit: 'hr',
      category: 'Advisory',
      itemType: 'service',
      defaultTaxRate: 15,
      active: true,
    },
    {
      id: 'inv_item_audit',
      sku: 'SRV-AUD-02',
      name: 'Infrastructure & Performance Audit',
      description: 'Comprehensive latency, security posture, and scalability assessment report',
      unitPrice: 650,
      unit: 'project',
      category: 'Auditing',
      itemType: 'service',
      defaultTaxRate: 15,
      active: true,
    },
    {
      id: 'inv_item_retainer',
      sku: 'SRV-RET-03',
      name: 'Monthly Cloud Security Retainer',
      description: 'Ongoing compliance monitoring, incident triage, and quarterly reviews',
      unitPrice: 2400,
      unit: 'month',
      category: 'Retainers',
      itemType: 'service',
      defaultTaxRate: 15,
      active: true,
    },
    {
      id: 'inv_item_design',
      sku: 'SRV-UX-04',
      name: 'Design System & UI Audit Sprint',
      description: 'One-week product interface architecture and component accessibility sprint',
      unitPrice: 1800,
      unit: 'sprint',
      category: 'Design',
      itemType: 'service',
      defaultTaxRate: 15,
      active: true,
    },
    {
      id: 'inv_item_hw_kit',
      sku: 'PRD-HW-10',
      name: 'Workstation Provisioning Kit',
      description: 'Pre-configured encrypted developer workstation hardware & docking package',
      unitPrice: 1250,
      unit: 'unit',
      category: 'Hardware',
      itemType: 'product',
      defaultTaxRate: 8.25,
      active: true,
    },
    {
      id: 'inv_item_license',
      sku: 'PRD-LIC-11',
      name: 'Enterprise Telemetry SDK License',
      description: 'Annual commercial seat license for observability & diagnostics connector',
      unitPrice: 490,
      unit: 'license',
      category: 'Software',
      itemType: 'product',
      defaultTaxRate: 10,
      active: true,
    },
  ];
}

export function buildInvoiceItemFromInventory(
  item: InventoryItem,
  options?: {
    quantity?: number;
    id?: string;
    overrideTaxRate?: number;
  }
): InvoiceItem {
  const qty = Math.max(0.5, options?.quantity ?? 1);
  const label = item.description.trim()
    ? `${item.name} -- ${item.description.trim()}`
    : item.name;
  return {
    id: options?.id ?? `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    description: label,
    quantity: qty,
    unitPrice: Math.max(0, Math.round(item.unitPrice * 100) / 100),
    taxRate: clampTaxRate(options?.overrideTaxRate ?? item.defaultTaxRate ?? 0),
    inventoryItemId: item.id,
    unit: item.unit,
  };
}

/**
 * Bulk tax percentage calculator: simultaneously applies a configurable tax percentage
 * to every line item in an invoice.
 */
export function applyBulkTaxRateToItems(
  items: InvoiceItem[],
  bulkTaxRatePct: number
): InvoiceItem[] {
  const safeRate = clampTaxRate(bulkTaxRatePct);
  return items.map((item) => ({
    ...item,
    taxRate: safeRate,
  }));
}

export interface LineItemTaxRow {
  itemId: string;
  appliedTaxRate: number;
  rawAmount: number;
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
}

export interface TaxRateGroupSummary {
  ratePct: number;
  taxableNet: number;
  taxAmount: number;
  itemCount: number;
}

export interface BulkInvoiceTaxTotals {
  rawItemsSum: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  effectiveTaxRatePct: number;
  hasMixedTaxRates: boolean;
  lineBreakdown: LineItemTaxRow[];
  taxGroups: TaxRateGroupSummary[];
}

/**
 * Computes per-line and aggregate subtotal, tax, and grand total supporting both
 * uniform invoice tax rates and per-line item tax rates in exclusive or inclusive mode.
 */
export function calculateLineItemTaxBreakdown(
  items: InvoiceItem[],
  fallbackTaxRatePct: number,
  taxMode: 'exclusive' | 'inclusive' = 'exclusive'
): BulkInvoiceTaxTotals {
  const safeFallback = clampTaxRate(fallbackTaxRatePct);
  const lineBreakdown: LineItemTaxRow[] = [];
  const rateGroupMap = new Map<number, TaxRateGroupSummary>();

  let rawItemsSum = 0;
  let subtotal = 0;
  let taxAmount = 0;
  let total = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    const appliedRate = clampTaxRate(
      item.taxRate !== undefined && Number.isFinite(item.taxRate)
        ? item.taxRate
        : safeFallback
    );
    const raw = Math.round(qty * price * 100) / 100;
    const rateFraction = appliedRate / 100;

    let net = raw;
    let lineTax = 0;
    let gross = raw;

    if (taxMode === 'exclusive') {
      lineTax = Math.round(raw * rateFraction * 100) / 100;
      gross = Math.round((raw + lineTax) * 100) / 100;
    } else {
      net = Math.round((raw / (1 + rateFraction)) * 100) / 100;
      lineTax = Math.round((raw - net) * 100) / 100;
      gross = raw;
    }

    rawItemsSum += raw;
    subtotal += net;
    taxAmount += lineTax;
    total += gross;

    lineBreakdown.push({
      itemId: item.id,
      appliedTaxRate: appliedRate,
      rawAmount: raw,
      netAmount: net,
      taxAmount: lineTax,
      grossAmount: gross,
    });

    const group = rateGroupMap.get(appliedRate) ?? {
      ratePct: appliedRate,
      taxableNet: 0,
      taxAmount: 0,
      itemCount: 0,
    };
    group.taxableNet = Math.round((group.taxableNet + net) * 100) / 100;
    group.taxAmount = Math.round((group.taxAmount + lineTax) * 100) / 100;
    group.itemCount += 1;
    rateGroupMap.set(appliedRate, group);
  }

  subtotal = Math.round(subtotal * 100) / 100;
  taxAmount = Math.round(taxAmount * 100) / 100;
  total = Math.round(total * 100) / 100;
  rawItemsSum = Math.round(rawItemsSum * 100) / 100;

  const effectiveTaxRatePct =
    subtotal > 0 ? Math.round((taxAmount / subtotal) * 10000) / 100 : safeFallback;

  const taxGroups = [...rateGroupMap.values()].sort((a, b) => b.ratePct - a.ratePct);

  return {
    rawItemsSum,
    subtotal,
    taxAmount,
    total,
    effectiveTaxRatePct,
    hasMixedTaxRates: taxGroups.length > 1,
    lineBreakdown,
    taxGroups,
  };
}

export function filterInventoryItems(
  items: InventoryItem[],
  query: string,
  typeFilter: 'all' | InventoryItemType = 'all'
): InventoryItem[] {
  const q = (query || '').trim().toLowerCase();
  return items.filter((item) => {
    if (typeFilter !== 'all' && item.itemType !== typeFilter) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (item.sku ?? '').toLowerCase().includes(q) ||
      (item.category ?? '').toLowerCase().includes(q) ||
      item.unit.toLowerCase().includes(q)
    );
  });
}
