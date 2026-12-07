import type {
  Budget,
  Client,
  CompanyProfile,
  Invoice,
  InvoiceCustomization,
  InvoiceTemplate,
  RecurrenceUnit,
  RecurringInvoiceSchedule,
  Transaction,
} from './types';
import { calculateInvoiceDraftTotals, formatMoney } from './financeEngine';

export const DEFAULT_INVOICE_CUSTOMIZATION: InvoiceCustomization = {
  layoutStyle: 'editorial',
  fontPair: 'jakarta_mono',
  customFontFamily: '',
  brandColor: '#1d4ed8',
  accentColor: '#eff6ff',
  headerTitle: 'INVOICE',
  showLogo: true,
  logoText: 'A&S',
  showTaxId: true,
  showRemittance: true,
  showQuantityColumn: true,
  showUnitPriceColumn: true,
  footerTagline: 'Thank you for your continued partnership.',
  customHeaderHtml: '',
  customFooterHtml: '',
  customCss: '',
};

export function createDefaultInvoiceTemplates(): InvoiceTemplate[] {
  return [
    {
      id: 'inv_tpl_executive',
      name: 'Executive Advisory Standard',
      description: 'Balanced editorial header with monogram badge, unit price breakdown, and full remittance box.',
      defaultTaxRate: 8.5,
      defaultDueDays: 20,
      defaultNotes: 'Payment due within Net 20. Reference invoice number on remittance.',
      defaultItems: [
        {
          id: 'tpl_exec_1',
          description: 'Technical Architecture & Advisory Services',
          quantity: 12,
          unitPrice: 185,
        },
        {
          id: 'tpl_exec_2',
          description: 'Infrastructure & Performance Audit Report',
          quantity: 1,
          unitPrice: 650,
        },
      ],
      customization: {
        ...DEFAULT_INVOICE_CUSTOMIZATION,
        layoutStyle: 'editorial',
        fontPair: 'jakarta_mono',
        brandColor: '#1d4ed8',
        accentColor: '#eff6ff',
        headerTitle: 'INVOICE',
        logoText: 'A&S',
      },
    },
    {
      id: 'inv_tpl_retainer',
      name: 'Minimal Retainer Statement',
      description: 'Streamlined monthly retainer statement with emerald accent and simplified line item view.',
      defaultTaxRate: 0,
      defaultDueDays: 15,
      defaultNotes: 'Monthly recurring retainer -- settled via ACH.',
      defaultItems: [
        {
          id: 'tpl_ret_1',
          description: 'Monthly Product & Systems Architecture Retainer',
          quantity: 1,
          unitPrice: 3600,
        },
      ],
      customization: {
        ...DEFAULT_INVOICE_CUSTOMIZATION,
        layoutStyle: 'compact',
        fontPair: 'jakarta_mono',
        brandColor: '#047857',
        accentColor: '#ecfdf5',
        headerTitle: 'RETAINER STATEMENT',
        logoText: 'AS',
        showUnitPriceColumn: false,
        footerTagline: 'Retainer cycle renews automatically on the 1st of each month.',
      },
    },
    {
      id: 'inv_tpl_technical',
      name: 'Detailed Engineering Breakdown',
      description: 'High-density technical specification invoice with custom HTML SLA header and monospace figures.',
      defaultTaxRate: 8.5,
      defaultDueDays: 30,
      defaultNotes: 'Net 30 commercial terms. All deliverables verified against sprint milestones.',
      defaultItems: [
        {
          id: 'tpl_tech_1',
          description: 'Distributed Data Pipeline Engineering Sprint',
          quantity: 20,
          unitPrice: 175,
        },
        {
          id: 'tpl_tech_2',
          description: 'Security & Compliance Penetration Verification',
          quantity: 6,
          unitPrice: 210,
        },
      ],
      customization: {
        ...DEFAULT_INVOICE_CUSTOMIZATION,
        layoutStyle: 'modern_split',
        fontPair: 'technical_mono',
        brandColor: '#0f172a',
        accentColor: '#f1f5f9',
        headerTitle: 'TAX INVOICE',
        logoText: 'DEV',
        customHeaderHtml:
          '<div class="custom-banner"><strong>SLA Tier:</strong> Enterprise Priority · <span>Ref: {{invoiceNumber}} for {{clientName}}</span></div>',
        customFooterHtml:
          '<div class="custom-note">Authorized by <strong>{{companyName}}</strong> · Settlement total: <code>{{totalDue}}</code></div>',
        customCss:
          '.custom-banner { background-color: #f8fafc; border-color: #cbd5e1; border-width: 1px; border-style: solid; border-radius: 10px; padding: 10px 12px; font-size: 11px; }\n.custom-note { color: #334155; font-size: 11px; padding-top: 4px; }',
      },
    },
  ];
}

export function advanceInvoiceScheduleDate(
  dateStr: string,
  interval: number,
  unit: RecurrenceUnit
): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const safeInterval = Math.max(1, Math.floor(interval || 1));
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  if (unit === 'day') {
    dt.setUTCDate(dt.getUTCDate() + safeInterval);
  } else if (unit === 'week') {
    dt.setUTCDate(dt.getUTCDate() + safeInterval * 7);
  } else if (unit === 'month') {
    const targetMonth = dt.getUTCMonth() + safeInterval;
    const origDay = d || 1;
    dt.setUTCDate(1);
    dt.setUTCMonth(targetMonth);
    const maxDayInTargetMonth = new Date(
      Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)
    ).getUTCDate();
    dt.setUTCDate(Math.min(origDay, maxDayInTargetMonth));
  } else if (unit === 'year') {
    dt.setUTCFullYear(dt.getUTCFullYear() + safeInterval);
  }
  return dt.toISOString().slice(0, 10);
}

export function addDaysToIsoDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + Math.max(0, Math.floor(days || 0)));
  return dt.toISOString().slice(0, 10);
}

export function resolveBudgetIdForDate(
  budgets: Budget[],
  activeBudgetId: string,
  dateStr: string
): string {
  const [y, m] = dateStr.split('-').map(Number);
  const matching = budgets.find((b) => b.year === y && b.month === m);
  if (matching) return matching.id;
  return activeBudgetId || budgets[0]?.id || 'budget_2026_11';
}

export interface ProcessDueRecurringInvoicesInput {
  schedules: RecurringInvoiceSchedule[];
  existingInvoices: Invoice[];
  existingTransactions: Transaction[];
  budgets: Budget[];
  activeBudgetId: string;
  clients: Client[];
  companyProfile: CompanyProfile;
  referenceDate: string; // YYYY-MM-DD
  idFactory?: (prefix: string) => string;
}

export interface ProcessDueRecurringInvoicesResult {
  updatedSchedules: RecurringInvoiceSchedule[];
  newInvoices: Invoice[];
  newTransactions: Transaction[];
}

export function evaluateDueRecurringInvoices(
  input: ProcessDueRecurringInvoicesInput
): ProcessDueRecurringInvoicesResult {
  const makeId =
    input.idFactory ??
    ((prefix: string) =>
      `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);

  const clientMap = new Map(input.clients.map((c) => [c.id, c]));
  let invoiceSequence = input.existingInvoices.length + 41;
  const newInvoices: Invoice[] = [];
  const newTransactions: Transaction[] = [];

  const updatedSchedules = input.schedules.map((schedule) => {
    if (!schedule.active || schedule.interval <= 0) {
      return schedule;
    }

    let cursor = schedule.nextIssueDate;
    let lastGenerated = schedule.lastGeneratedDate;
    let count = schedule.generatedCount;
    let safety = 0;

    while (
      cursor <= input.referenceDate &&
      (!schedule.endDate || cursor <= schedule.endDate) &&
      safety < 36
    ) {
      safety++;

      // Avoid duplicate generation for the exact same schedule and issueDate
      const alreadyExists =
        input.existingInvoices.some(
          (inv) => inv.recurringScheduleId === schedule.id && inv.issueDate === cursor
        ) ||
        newInvoices.some(
          (inv) => inv.recurringScheduleId === schedule.id && inv.issueDate === cursor
        );

      if (!alreadyExists) {
        const invId = makeId('inv_out');
        const invNum = `${input.companyProfile.invoicePrefix}-${String(invoiceSequence++).padStart(
          3,
          '0'
        )}`;
        const dueDate = addDaysToIsoDate(cursor, schedule.dueDaysOffset);

        const divisor =
          schedule.taxMode === 'inclusive' && schedule.taxRate > 0
            ? 1 + schedule.taxRate / 100
            : 1;
        const normalizedItems = schedule.items.map((it, idx) => ({
          ...it,
          id: `${invId}_item_${idx + 1}`,
          description: it.description.trim() || schedule.title,
          unitPrice: Math.round((it.unitPrice / divisor) * 100) / 100,
        }));

        const totals = calculateInvoiceDraftTotals(
          schedule.items,
          schedule.taxRate,
          schedule.taxMode
        );

        let ledgerTxId: string | undefined;
        if (schedule.autoLogToLedger) {
          ledgerTxId = makeId('tx');
          const clientName = clientMap.get(schedule.clientId)?.name ?? 'Client';
          const targetBudgetId = resolveBudgetIdForDate(
            input.budgets,
            input.activeBudgetId,
            cursor
          );

          newTransactions.push({
            id: ledgerTxId,
            budgetId: targetBudgetId,
            accountId: schedule.ledgerAccountId || 'acc_business',
            categoryId: schedule.ledgerCategoryId || 'cat_retainer',
            type: 'income',
            status: schedule.ledgerTransactionStatus || 'actual',
            description: `${clientName} -- ${schedule.title} (${invNum})`,
            amount: totals.total,
            date: cursor,
            notes: `Auto-generated from recurring invoice schedule "${schedule.title}"`,
            tagIds: ['tag_client', 'tag_recurring'],
            reconciled: false,
          });
        }

        newInvoices.push({
          id: invId,
          invoiceNumber: invNum,
          clientId: schedule.clientId,
          issueDate: cursor,
          dueDate,
          currency: schedule.currency,
          taxRate: schedule.taxRate,
          items: normalizedItems,
          payments: [],
          status: schedule.invoiceStatus || 'sent',
          notes: schedule.notes,
          templateId: schedule.templateId,
          customization: schedule.customization
            ? { ...schedule.customization }
            : undefined,
          recurringScheduleId: schedule.id,
          ledgerTransactionId: ledgerTxId,
        });

        lastGenerated = cursor;
        count += 1;
      }

      const nextCursor = advanceInvoiceScheduleDate(cursor, schedule.interval, schedule.unit);
      if (nextCursor <= cursor) break;
      cursor = nextCursor;
    }

    if (cursor === schedule.nextIssueDate && count === schedule.generatedCount) {
      return schedule;
    }

    return {
      ...schedule,
      nextIssueDate: cursor,
      lastGeneratedDate: lastGenerated,
      generatedCount: count,
    };
  });

  return {
    updatedSchedules,
    newInvoices,
    newTransactions,
  };
}

export interface InvoiceTemplateVariableContext {
  companyName: string;
  companyEmail: string;
  companyTaxId: string;
  companyAddress: string;
  bankDetails: string;
  clientName: string;
  clientContact: string;
  clientEmail: string;
  clientAddress: string;
  clientTaxId: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  subtotal: string;
  taxAmount: string;
  totalDue: string;
  notes: string;
}

export function buildInvoiceVariableContext(params: {
  companyProfile: CompanyProfile;
  client?: Client;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  notes?: string;
}): InvoiceTemplateVariableContext {
  return {
    companyName: params.companyProfile.companyName,
    companyEmail: params.companyProfile.email,
    companyTaxId: params.companyProfile.taxId,
    companyAddress: params.companyProfile.address,
    bankDetails: params.companyProfile.bankDetails,
    clientName: params.client?.name ?? 'Valued Client',
    clientContact: params.client?.contactName ?? 'Accounts Payable',
    clientEmail: params.client?.email ?? '',
    clientAddress: params.client?.address ?? '',
    clientTaxId: params.client?.taxId ?? '',
    invoiceNumber: params.invoiceNumber || 'DRAFT',
    issueDate: params.issueDate,
    dueDate: params.dueDate,
    currency: params.currency,
    subtotal: formatMoney(params.subtotal, params.currency),
    taxAmount: formatMoney(params.taxAmount, params.currency),
    totalDue: formatMoney(params.total, params.currency),
    notes: params.notes ?? '',
  };
}

export function interpolateInvoiceVariables(
  rawTemplate: string,
  ctx: InvoiceTemplateVariableContext
): string {
  if (!rawTemplate) return '';
  return rawTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(ctx, key)) {
      return String(ctx[key as keyof InvoiceTemplateVariableContext] ?? '');
    }
    return '';
  });
}

// ============================================================================
// SAFE HTML-TO-AST & SCOPED CSS PARSER (Zero dangerouslySetInnerHTML / Zero XSS)
// ============================================================================

const ALLOWED_HTML_TAGS = new Set([
  'div',
  'span',
  'p',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'small',
  'h1',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'hr',
  'br',
  'blockquote',
  'code',
  'section',
  'header',
  'footer',
  'a',
]);

const VOID_HTML_TAGS = new Set(['br', 'hr']);

const BLOCKED_CONTAINER_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'meta',
  'link',
  'base',
]);

export interface SafeHtmlElementNode {
  type: 'element';
  tag: string;
  attrs: {
    className?: string;
    title?: string;
    href?: string;
    colSpan?: number;
    rowSpan?: number;
    inlineStyle?: Record<string, string>;
  };
  children: SafeHtmlNode[];
}

export interface SafeHtmlTextNode {
  type: 'text';
  text: string;
}

export type SafeHtmlNode = SafeHtmlElementNode | SafeHtmlTextNode;

export function isSafeHrefUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  // Block control chars & dangerous schemes
  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('data:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('file:')
  ) {
    return false;
  }
  return (
    normalized.startsWith('https://') ||
    normalized.startsWith('http://') ||
    normalized.startsWith('mailto:')
  );
}

const ALLOWED_CSS_PROPERTIES: Record<string, string> = {
  color: 'color',
  'background-color': 'backgroundColor',
  background: 'backgroundColor',
  'border-color': 'borderColor',
  'border-width': 'borderWidth',
  'border-style': 'borderStyle',
  'border-radius': 'borderRadius',
  border: 'border',
  'border-top': 'borderTop',
  'border-bottom': 'borderBottom',
  'border-left': 'borderLeft',
  'border-right': 'borderRight',
  padding: 'padding',
  'padding-top': 'paddingTop',
  'padding-bottom': 'paddingBottom',
  'padding-left': 'paddingLeft',
  'padding-right': 'paddingRight',
  margin: 'margin',
  'margin-top': 'marginTop',
  'margin-bottom': 'marginBottom',
  'font-family': 'fontFamily',
  'font-size': 'fontSize',
  'font-weight': 'fontWeight',
  'font-style': 'fontStyle',
  'letter-spacing': 'letterSpacing',
  'text-transform': 'textTransform',
  'text-align': 'textAlign',
  'text-decoration': 'textDecoration',
  'line-height': 'lineHeight',
  'box-shadow': 'boxShadow',
  opacity: 'opacity',
  display: 'display',
  gap: 'gap',
  'justify-content': 'justifyContent',
  'align-items': 'alignItems',
};

export function isSafeCssValue(val: string): boolean {
  const cleaned = val.trim();
  if (!cleaned || cleaned.length > 160) return false;
  const lower = cleaned.toLowerCase();
  if (
    lower.includes('url(') ||
    lower.includes('expression(') ||
    lower.includes('javascript:') ||
    lower.includes('data:') ||
    lower.includes('@import') ||
    lower.includes('behavior:') ||
    lower.includes('-moz-binding') ||
    lower.includes('<') ||
    lower.includes('>')
  ) {
    return false;
  }
  return true;
}

export function parseSafeInlineDeclarationBlock(
  declarationText: string
): Record<string, string> {
  const styleObj: Record<string, string> = {};
  const declarations = declarationText.split(';');
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) continue;
    const rawProp = decl.slice(0, colonIdx).trim().toLowerCase();
    const rawVal = decl
      .slice(colonIdx + 1)
      .replace(/!important/gi, '')
      .trim();
    if (!isSafeCssValue(rawVal)) continue;

    if (rawProp.startsWith('--inv-')) {
      styleObj[rawProp] = rawVal;
      continue;
    }
    const reactProp = ALLOWED_CSS_PROPERTIES[rawProp];
    if (reactProp) {
      styleObj[reactProp] = rawVal;
    }
  }
  return styleObj;
}

function parseAttributes(attrString: string): SafeHtmlElementNode['attrs'] {
  const attrs: SafeHtmlElementNode['attrs'] = {};
  const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(attrString)) !== null) {
    const name = match[1].toLowerCase();
    const value = (match[2] ?? match[3] ?? match[4] ?? '').trim();

    // Explicitly block all event handler attributes (onclick, onerror, onload, etc.)
    if (name.startsWith('on')) continue;

    if (name === 'class' || name === 'classname') {
      const safeClasses = value
        .split(/\s+/)
        .filter((c) => /^[a-zA-Z0-9_-]{1,48}$/.test(c))
        .join(' ');
      if (safeClasses) attrs.className = safeClasses;
    } else if (name === 'title') {
      attrs.title = value.slice(0, 120);
    } else if (name === 'href') {
      if (isSafeHrefUrl(value)) {
        attrs.href = value;
      }
    } else if (name === 'colspan') {
      const n = parseInt(value, 10);
      if (n >= 1 && n <= 12) attrs.colSpan = n;
    } else if (name === 'rowspan') {
      const n = parseInt(value, 10);
      if (n >= 1 && n <= 12) attrs.rowSpan = n;
    } else if (name === 'style') {
      const parsedStyle = parseSafeInlineDeclarationBlock(value);
      if (Object.keys(parsedStyle).length > 0) {
        attrs.inlineStyle = parsedStyle;
      }
    }
  }
  return attrs;
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function parseSafeHtmlToAst(rawHtml: string): SafeHtmlNode[] {
  if (!rawHtml || !rawHtml.trim()) return [];

  // Strip HTML comments first
  const withoutComments = rawHtml.replace(/<!--[\s\S]*?-->/g, '');

  const rootChildren: SafeHtmlNode[] = [];
  const stack: SafeHtmlElementNode[] = [];
  let blockedDepth = 0;
  let blockedTag: string | null = null;

  const tagRegex = /<\/?([a-zA-Z0-9-]+)([^>]*)>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const currentChildren = (): SafeHtmlNode[] =>
    stack.length > 0 ? stack[stack.length - 1].children : rootChildren;

  while ((match = tagRegex.exec(withoutComments)) !== null) {
    const fullMatch = match[0];
    const tagName = match[1].toLowerCase();
    const attrPart = match[2] ?? '';
    const isClosing = fullMatch.startsWith('</');
    const isSelfClosing = fullMatch.endsWith('/>') || VOID_HTML_TAGS.has(tagName);

    // Emit preceding text if not inside a blocked tag
    if (match.index > lastIndex && blockedDepth === 0) {
      const textSegment = decodeBasicEntities(withoutComments.slice(lastIndex, match.index));
      if (textSegment) {
        currentChildren().push({ type: 'text', text: textSegment });
      }
    }
    lastIndex = tagRegex.lastIndex;

    // Handle blocked containers (<script>, <style>, <iframe>, <svg>, etc.) -- drop their entire subtree
    if (blockedDepth > 0) {
      if (tagName === blockedTag) {
        if (isClosing) {
          blockedDepth = Math.max(0, blockedDepth - 1);
          if (blockedDepth === 0) blockedTag = null;
        } else if (!isSelfClosing) {
          blockedDepth++;
        }
      }
      continue;
    }

    if (BLOCKED_CONTAINER_TAGS.has(tagName)) {
      if (!isClosing && !isSelfClosing) {
        blockedDepth = 1;
        blockedTag = tagName;
      }
      continue;
    }

    // Ignore unknown tags while keeping their safe inner text/children
    if (!ALLOWED_HTML_TAGS.has(tagName)) {
      continue;
    }

    if (isClosing) {
      // Pop matching tag from stack
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === tagName) {
          stack.splice(i);
          break;
        }
      }
      continue;
    }

    const node: SafeHtmlElementNode = {
      type: 'element',
      tag: tagName,
      attrs: parseAttributes(attrPart),
      children: [],
    };

    currentChildren().push(node);
    if (!isSelfClosing) {
      stack.push(node);
    }
  }

  if (lastIndex < withoutComments.length && blockedDepth === 0) {
    const trailingText = decodeBasicEntities(withoutComments.slice(lastIndex));
    if (trailingText) {
      currentChildren().push({ type: 'text', text: trailingText });
    }
  }

  return rootChildren;
}

export interface ScopedCssRules {
  selectors: Record<string, Record<string, string>>;
}

/**
 * Parses advanced user CSS rules into a selector -> safe React inline style dictionary.
 * Supports class selectors (e.g. `.invoice-sheet`, `.invoice-header`, `.invoice-title`,
 * `.invoice-table`, `.invoice-totals`, `.invoice-remittance`, `.custom-banner`, etc.)
 * and `:root` / `#printable-invoice-sheet` rules without injecting raw <style> tags.
 */
export function parseSafeScopedCss(rawCss: string): ScopedCssRules {
  const selectors: Record<string, Record<string, string>> = {};
  if (!rawCss || !rawCss.trim()) {
    return { selectors };
  }

  // Strip CSS comments
  const cleaned = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const ruleRegex = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;

  while ((match = ruleRegex.exec(cleaned)) !== null) {
    const selectorGroup = match[1].trim();
    const declarationBlock = match[2].trim();
    if (!selectorGroup || !declarationBlock) continue;
    // Block @media / @import / @keyframes
    if (selectorGroup.startsWith('@')) continue;

    const styleObj = parseSafeInlineDeclarationBlock(declarationBlock);
    if (Object.keys(styleObj).length === 0) continue;

    const rawSelectors = selectorGroup.split(',').map((s) => s.trim());
    for (const sel of rawSelectors) {
      // Normalize `#printable-invoice-sheet` or `:root` to `.invoice-sheet`
      const normalized =
        sel === ':root' || sel === '#printable-invoice-sheet'
          ? '.invoice-sheet'
          : sel;

      // Only allow simple class selectors (e.g. `.invoice-title`, `.custom-banner`) or tag names
      if (/^\.[a-zA-Z0-9_-]{1,48}$/.test(normalized) || /^[a-z0-9]{1,12}$/.test(normalized)) {
        selectors[normalized] = {
          ...(selectors[normalized] ?? {}),
          ...styleObj,
        };
      }
    }
  }

  return { selectors };
}
