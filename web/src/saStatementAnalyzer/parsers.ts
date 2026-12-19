// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {classifyTransaction} from './categorizer.ts';
import {absCents, maxCents, parseZarAmountToCents} from './money.ts';
import type {
  AccountOwnership,
  AccountType,
  BankAccount,
  SouthAfricanBank,
  Transaction,
} from './types.ts';

export {parseZarAmountToCents};

export interface ParsedStatementResult {
  detectedBank: SouthAfricanBank;
  accountName: string;
  accountNumberMasked: string;
  accountType: AccountType;
  detectedOwnership: AccountOwnership;
  detectedBusinessName?: string;
  transactions: Omit<Transaction, 'accountId'>[];
  endingBalanceCents?: bigint;
  warnings: string[];
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

export function detectBankFromContent(
  text: string,
  filename = '',
  fallbackBank: SouthAfricanBank = 'Standard Bank',
): SouthAfricanBank {
  const combined = `${filename}\n${text.slice(0, 3000)}`.toUpperCase();
  if (combined.includes('INVESTEC')) return 'Investec';
  if (combined.includes('RMB') || combined.includes('RAND MERCHANT BANK')) return 'RMB';
  if (combined.includes('STANDARD BANK') || combined.includes('SBSA') || combined.includes('PRESTIGE ACC')) {
    return 'Standard Bank';
  }
  if (combined.includes('FIRST NATIONAL BANK') || combined.includes('FNB')) return 'FNB';
  if (combined.includes('CAPITEC')) return 'Capitec';
  if (combined.includes('NEDBANK')) return 'Nedbank';
  if (combined.includes('DISCOVERY BANK')) return 'Discovery Bank';
  if (combined.includes('ABSA')) return 'Absa';
  return fallbackBank;
}

export function parseSaDate(raw: string): string | null {
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return null;

  // YYYY-MM-DD or YYYY/MM/DD or YYYYMMDD
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const compactMatch = trimmed.match(/^(\d{4})(\d{2})(\d{2})/);
  if (compactMatch) {
    const [, y, m, d] = compactMatch;
    const monthNum = Number(m);
    const dayNum = Number(d);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY (South African standard day-first)
  const dmyNumeric = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmyNumeric) {
    const [, d, m, y] = dmyNumeric;
    const monthNum = Number(m);
    const dayNum = Number(d);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  // DD MMM YYYY or DD-MMM-YYYY or DD MMM YY (common in Investec & Standard Bank PDFs)
  const dmyAlpha = trimmed.match(/^(\d{1,2})[\s/-]+([A-Za-z]{3})[a-z]*[\s,/-]+(\d{2,4})/);
  if (dmyAlpha) {
    const [, d, monRaw, yRaw] = dmyAlpha;
    const mon = MONTH_MAP[monRaw.toLowerCase().slice(0, 3)];
    if (mon) {
      const year = yRaw.length === 2 ? `20${yRaw}` : yRaw;
      return `${year}-${mon}-${d.padStart(2, '0')}`;
    }
  }

  return null;
}

function splitCsvRow(line: string, delimiter: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function parseOfxTransactions(text: string): Omit<Transaction, 'accountId'>[] {
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  const results: Omit<Transaction, 'accountId'>[] = [];
  blocks.forEach((block, idx) => {
    const dtMatch = block.match(/<DTPOSTED>([^\r\n<]+)/i);
    const amtMatch = block.match(/<TRNAMT>([^\r\n<]+)/i);
    const nameMatch = block.match(/<NAME>([^\r\n<]+)/i);
    const memoMatch = block.match(/<MEMO>([^\r\n<]+)/i);

    const date = dtMatch ? parseSaDate(dtMatch[1].slice(0, 8)) : null;
    const amountCents = amtMatch ? parseZarAmountToCents(amtMatch[1]) : null;
    const desc = [nameMatch?.[1], memoMatch?.[1]]
      .filter(Boolean)
      .join(' ')
      .trim();

    if (date && amountCents !== null && desc) {
      const cls = classifyTransaction(desc, amountCents);
      results.push({
        id: `ofx-${date}-${idx}-${absCents(amountCents).toString()}`,
        date,
        description: desc,
        normalizedMerchant: cls.normalizedMerchant,
        amountCents,
        category: cls.category,
        feeSubType: cls.feeSubType,
        isRecurringFee: cls.isRecurringFee,
        isSubscription: cls.isSubscription,
      });
    }
  });
  return results;
}

export function sanitizeOcrNumericNoise(raw: string): string {
  // Correct common Tesseract OCR substitutions inside ZAR amounts (e.g. "R 1,24O.OO" -> "R 1,240.00")
  return raw.replace(
    /([+-]?\s*R\s*[\dOIl,\s]+[.,][\dOIl]{2}\b)/gi,
    (segment) =>
      segment
        .replace(/R/i, 'R')
        .replace(/(?<=\d|\s|[.,])O|O(?=\d|[.,])/g, '0')
        .replace(/(?<=\d|[.,])[Il]|[Il](?=\d|[.,])/g, '1'),
  );
}

function parsePdfOrTextLines(text: string): Omit<Transaction, 'accountId'>[] {
  const cleanedText = sanitizeOcrNumericNoise(text);
  const lines = cleanedText
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/\s+/g, ' '))
    .filter((l) => l.length >= 4);

  const results: Omit<Transaction, 'accountId'>[] = [];

  // Pattern A: Single-line statement or OCR row: Date + Description + Amount (+ optional Balance)
  const linePattern =
    /^(\d{4}[-/]\d{2}[-/]\d{2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}\s+[A-Za-z]{3}[a-z]*\s+\d{2,4})\s+(.+?)\s+([-+(]?\s*R?\s*[\d, ]+[.,]\d{2}\s*(?:DR|CR|\))?)(?:\s+([-+(]?\s*R?\s*[\d, ]+[.,]\d{2}\s*(?:DR|CR|\))?))?$/i;

  // Pattern B: Mobile banking app screenshot group-date header (e.g. "14 Nov 2026" or "05 November 2026")
  // followed by lines like "CHECKERS SIXTY60 ROSEBANK -R 845.00"
  const merchantAmtOnlyPattern =
    /^([A-Za-z0-9*'./& -]{3,}?)\s+([-+(]\s*R?\s*[\d, ]+[.,]\d{2}\)?|R\s*[\d, ]+[.,]\d{2}\s*(?:DR|CR)?)$/i;

  let activeHeaderDate: string | null = null;

  lines.forEach((line, idx) => {
    const standaloneDate = parseSaDate(line);
    if (standaloneDate && line.split(/\s+/).length <= 4 && !/\d+\.\d{2}/.test(line)) {
      activeHeaderDate = standaloneDate;
      return;
    }

    const match = line.match(linePattern);
    if (match) {
      const [, rawDate, rawDesc, rawAmt1, rawAmt2] = match;
      const date = parseSaDate(rawDate);
      const amountCents = parseZarAmountToCents(rawAmt1);
      const balanceCents = rawAmt2 ? parseZarAmountToCents(rawAmt2) ?? undefined : undefined;
      if (!date || amountCents === null || amountCents === 0n) return;
      activeHeaderDate = date;

      const cls = classifyTransaction(rawDesc, amountCents);
      results.push({
        id: `txt-${date}-${idx}-${absCents(amountCents).toString()}`,
        date,
        description: rawDesc.trim(),
        normalizedMerchant: cls.normalizedMerchant,
        amountCents,
        balanceAfterCents: balanceCents,
        category: cls.category,
        feeSubType: cls.feeSubType,
        isRecurringFee: cls.isRecurringFee,
        isSubscription: cls.isSubscription,
      });
      return;
    }

    if (activeHeaderDate) {
      const mobileMatch = line.match(merchantAmtOnlyPattern);
      if (mobileMatch) {
        const [, rawDesc, rawAmt] = mobileMatch;
        if (/balance|opening|closing|statement|total/i.test(rawDesc)) return;
        let amountCents = parseZarAmountToCents(rawAmt);
        if (amountCents === null || amountCents === 0n) return;
        // In mobile screenshots without explicit +/- sign, fees/purchases default to outflow unless Salary/Credit/Transfer from
        if (
          amountCents > 0n &&
          !/^[+]|\bCR\b|SALARY|CREDIT\s*INTEREST|TRF\s*FROM|DIVIDEND|TOPUP\s*RECEIVED/i.test(
            `${rawDesc} ${rawAmt}`,
          )
        ) {
          amountCents = -absCents(amountCents);
        }
        const cls = classifyTransaction(rawDesc, amountCents);
        results.push({
          id: `ocr-${activeHeaderDate}-${idx}-${absCents(amountCents).toString()}`,
          date: activeHeaderDate,
          description: rawDesc.trim(),
          normalizedMerchant: cls.normalizedMerchant,
          amountCents,
          category: cls.category,
          feeSubType: cls.feeSubType,
          isRecurringFee: cls.isRecurringFee,
          isSubscription: cls.isSubscription,
        });
      }
    }
  });

  return results;
}

export function parseBankStatementText(
  text: string,
  options?: {
    filename?: string;
    overrideBank?: SouthAfricanBank;
    overrideAccountName?: string;
    overrideOwnership?: AccountOwnership;
    overrideAccountType?: AccountType;
    overrideBusinessName?: string;
  },
): ParsedStatementResult {
  const warnings: string[] = [];
  const detectedBank =
    options?.overrideBank ?? detectBankFromContent(text, options?.filename);

  const accNumMatch =
    text.match(/(?:ACCOUNT|ACC(?:\s*NO)?)[^\r\n]*?(?:\*+|X+|•+|\b)(\d{4})\b/i) ??
    text.match(/(?:\*{2,}|X{2,}|•{2,})\s*(\d{4})\b/i);
  const maskedDigits = accNumMatch ? accNumMatch[1] : String(1000 + (text.length % 8999));
  const accountNumberMasked = `•••• ${maskedDigits}`;

  const headerTopLines = text
    .split(/\r?\n/)
    .slice(0, 3)
    .join('\n');
  const headerInspect = `${options?.filename ?? ''}\n${headerTopLines}`;
  const ptyMatch = headerTopLines.match(
    /([A-Z][A-Za-z0-9&' ]{2,38}\s+(?:\(PTY\)\s*LTD|PTY\s*LTD|CLOSE\s*CORPORATION|INC\.?))\b/i,
  );
  const looksBusiness =
    Boolean(ptyMatch) ||
    /\b(BUSINESS\s*(CURRENT|CHEQUE|PLATINUM|ACCOUNT|ONLINE)|COMMERCIAL\s*(ACCOUNT|MONEY\s*MARKET|CALL)|CORPORATE\s*(CARD|CASH|ACCOUNT)|SARS\s*VAT201)\b/i.test(
      `${headerInspect}\n${text.slice(0, 1200)}`,
    );

  const detectedOwnership: AccountOwnership =
    options?.overrideOwnership ?? (looksBusiness ? 'business' : 'personal');
  const detectedBusinessName =
    options?.overrideBusinessName?.trim() ||
    (ptyMatch
      ? ptyMatch[1]
          .replace(/^.*?(?:Account|Statement)\s*[ - :-]\s*/i, '')
          .trim()
      : undefined);

  const defaultTypeByBank: Record<SouthAfricanBank, AccountType> = {
    'Standard Bank': 'Prestige Current',
    Investec: 'Private Bank Account',
    RMB: 'Private Suite',
    FNB: 'Transactional',
    Capitec: 'Transactional',
    Nedbank: 'Transactional',
    'Discovery Bank': 'Private Suite',
    Absa: 'Transactional',
  };

  const accountType: AccountType =
    options?.overrideAccountType ??
    (detectedOwnership === 'business'
      ? 'Business Current'
      : defaultTypeByBank[detectedBank]);

  const accountName =
    options?.overrideAccountName?.trim() ||
    (detectedOwnership === 'business' && detectedBusinessName
      ? `${detectedBank} ${accountType}  -  ${detectedBusinessName}`
      : `${detectedBank} ${accountType}`);

  // 1. Check OFX
  if (/<OFX>|<STMTTRN>/i.test(text)) {
    const txs = parseOfxTransactions(text);
    return {
      detectedBank,
      accountName,
      accountNumberMasked,
      accountType,
      detectedOwnership,
      detectedBusinessName,
      transactions: txs,
      endingBalanceCents: txs[txs.length - 1]?.balanceAfterCents,
      warnings: txs.length === 0 ? ['No valid OFX transactions found.'] : [],
    };
  }

  // 2. Try CSV / Delimited parsing
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const sampleHeaderBlock = lines.slice(0, 10).join('\n');
  const semicolonCount = (sampleHeaderBlock.match(/;/g) || []).length;
  const commaCount = (sampleHeaderBlock.match(/,/g) || []).length;
  const delimiter = semicolonCount > commaCount ? ';' : ',';

  let headerIdx = -1;
  let dateCol = -1;
  let descCol = -1;
  let amountCol = -1;
  let debitCol = -1;
  let creditCol = -1;
  let balanceCol = -1;

  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    const cols = splitCsvRow(lines[i], delimiter).map((c) => c.toLowerCase());
    if (cols.length < 3) continue;
    const dIdx = cols.findIndex((c) => /date|posted/i.test(c));
    const descIdx = cols.findIndex((c) => /desc|narration|merchant|particulars|reference|details/i.test(c));
    const amtIdx = cols.findIndex((c) => /^amount$|^value$|^zar$|^amount\s*\(zar\)$/i.test(c));
    const drIdx = cols.findIndex((c) => /debit|money\s*out|outflow/i.test(c));
    const crIdx = cols.findIndex((c) => /credit|money\s*in|inflow/i.test(c));
    const balIdx = cols.findIndex((c) => /balance/i.test(c));

    if (dIdx !== -1 && descIdx !== -1 && (amtIdx !== -1 || drIdx !== -1 || crIdx !== -1)) {
      headerIdx = i;
      dateCol = dIdx;
      descCol = descIdx;
      amountCol = amtIdx;
      debitCol = drIdx;
      creditCol = crIdx;
      balanceCol = balIdx;
      break;
    }
  }

  const transactions: Omit<Transaction, 'accountId'>[] = [];

  if (headerIdx !== -1) {
    for (let i = headerIdx + 1; i < lines.length; i++) {
      const cols = splitCsvRow(lines[i], delimiter);
      if (cols.length <= Math.max(dateCol, descCol)) continue;
      const date = parseSaDate(cols[dateCol]);
      const description = cols[descCol]?.replace(/^["']|["']$/g, '').trim();
      if (!date || !description) continue;

      let amountCents: bigint | null = null;
      if (amountCol !== -1 && cols[amountCol]) {
        amountCents = parseZarAmountToCents(cols[amountCol]);
      } else {
        const dr = debitCol !== -1 && cols[debitCol] ? parseZarAmountToCents(cols[debitCol]) : null;
        const cr = creditCol !== -1 && cols[creditCol] ? parseZarAmountToCents(cols[creditCol]) : null;
        if (dr !== null && absCents(dr) > 0n) {
          amountCents = -absCents(dr);
        } else if (cr !== null && absCents(cr) > 0n) {
          amountCents = absCents(cr);
        }
      }

      if (amountCents === null || amountCents === 0n) continue;
      const balanceAfterCents =
        balanceCol !== -1 && cols[balanceCol]
          ? parseZarAmountToCents(cols[balanceCol]) ?? undefined
          : undefined;

      const cls = classifyTransaction(description, amountCents);
      transactions.push({
        id: `csv-${date}-${i}-${absCents(amountCents).toString()}`,
        date,
        description,
        normalizedMerchant: cls.normalizedMerchant,
        amountCents,
        balanceAfterCents,
        category: cls.category,
        feeSubType: cls.feeSubType,
        isRecurringFee: cls.isRecurringFee,
        isSubscription: cls.isSubscription,
      });
    }
  } else {
    // Headerless CSV (e.g. Standard Bank export: Date, Amount, Balance, Description OR Date, Description, Amount, Balance)
    for (let i = 0; i < lines.length; i++) {
      const cols = splitCsvRow(lines[i], delimiter);
      if (cols.length < 3) continue;
      const date = parseSaDate(cols[0]);
      if (!date) continue;

      // Check whether col[1] is amount (Standard Bank raw format) or description
      const col1Amt = parseZarAmountToCents(cols[1]);
      const col2Amt = parseZarAmountToCents(cols[2]);

      let description = '';
      let amountCents: bigint | null = null;
      let balanceAfterCents: bigint | undefined;

      if (col1Amt !== null && !/[A-Za-z]{3,}/.test(cols[1])) {
        amountCents = col1Amt;
        description = cols[3] ? `${cols[2]} ${cols[3]}`.trim() : cols[2];
      } else if (col2Amt !== null) {
        description = cols[1];
        amountCents = col2Amt;
        balanceAfterCents = cols[3] ? parseZarAmountToCents(cols[3]) ?? undefined : undefined;
      }

      if (!description || amountCents === null || amountCents === 0n) continue;
      const cls = classifyTransaction(description, amountCents);
      transactions.push({
        id: `hcsv-${date}-${i}-${absCents(amountCents).toString()}`,
        date,
        description,
        normalizedMerchant: cls.normalizedMerchant,
        amountCents,
        balanceAfterCents,
        category: cls.category,
        feeSubType: cls.feeSubType,
        isRecurringFee: cls.isRecurringFee,
        isSubscription: cls.isSubscription,
      });
    }
  }

  // 3. Fallback to PDF / raw tabular statement line extraction
  if (transactions.length === 0) {
    const pdfTxs = parsePdfOrTextLines(text);
    transactions.push(...pdfTxs);
  }

  if (transactions.length === 0) {
    warnings.push(
      'Could not extract statement rows. Ensure the file contains Date, Description, and ZAR Amount columns.',
    );
  }

  const latestWithBalance = [...transactions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .reverse()
    .find((t) => typeof t.balanceAfterCents === 'bigint');

  return {
    detectedBank,
    accountName,
    accountNumberMasked,
    accountType,
    detectedOwnership,
    detectedBusinessName,
    transactions,
    endingBalanceCents: latestWithBalance?.balanceAfterCents,
    warnings,
  };
}

export function generateSampleStatementCsv(bank: SouthAfricanBank): {
  filename: string;
  content: string;
} {
  if (bank === 'Capitec') {
    return {
      filename: 'Capitec_GlobalOne_Statement_Nov2026.csv',
      content: [
        'Account: Capitec Global One ****7742',
        'Date,Description,Debit,Credit,Balance',
        '2026-11-01,CAPITEC MONTHLY ADMIN FEE,7.50,,18420.50',
        '2026-11-03,CHECKERS SIXTY60 ROSEBANK,845.00,,17575.50',
        '2026-11-05,NETFLIX.COM SANDTON,199.00,,17376.50',
        '2026-11-10,SASWITCH ATM CASH WITHDRAWAL FEE,10.00,,17366.50',
        '2026-11-14,TRF FROM STD BANK PRESTIGE,,6500.00,23866.50',
        '2026-11-18,WOOLWORTHS FOOD HYDE PARK,1120.40,,22746.10',
        '2026-11-25,CREDIT INTEREST RECEIVED,,94.20,22840.30',
      ].join('\n'),
    };
  }

  if (bank === 'FNB') {
    return {
      filename: 'FNB_Premier_Cheque_Nov2026.csv',
      content: [
        'First National Bank Statement  -  Account ****6190',
        'Date,Description,Amount,Balance',
        '01/11/2026,FNB PREMIER MONTHLY ACCOUNT FEE,-259.00,41200.00',
        '01/11/2026,EBUCKS LINKAGE FEE,-25.00,41175.00',
        '04/11/2026,DISCOVERY VITALITY DEBIT ORDER,-399.00,40776.00',
        '08/11/2026,AFRIHOST FIBRE DEBIT ORDER,-899.00,39877.00',
        '12/11/2026,PICK N PAY NICOLWAY,-1430.25,38446.75',
        '19/11/2026,INTL POS CURRENCY CONVERSION FEE,-142.50,38304.25',
        '25/11/2026,EXECUTIVE SALARY CREDIT,58500.00,96804.25',
      ].join('\n'),
    };
  }

  if (bank === 'Investec') {
    return {
      filename: 'Investec_Private_Bank_OctNov2026.csv',
      content: [
        'Investec Private Bank Account ****8812',
        'Posting Date,Description,Debit,Credit,Running Balance',
        '02 Nov 2026,INVESTEC PRIVATE BANK ACCOUNT FEE,635.00,,142800.00',
        '05 Nov 2026,APPLE.COM/BILL ICLOUD,149.00,,142651.00',
        '09 Nov 2026,CURRENCY CONVERSION COMMISSION LONDON,385.00,,142266.00',
        '15 Nov 2026,WOOLWORTHS MELROSE ARCH,1940.00,,140326.00',
        '28 Nov 2026,CREDIT INTEREST EARNED,,612.40,140938.40',
      ].join('\n'),
    };
  }

  if (bank === 'RMB') {
    return {
      filename: 'RMB_Private_Bank_Suite_Nov2026.csv',
      content: [
        'Rand Merchant Bank Private Suite ****3379',
        'Date;Description;Amount;Balance',
        '2026/11/01;RMB PRIVATE SUITE BUNDLE FEE;-595.00;68450.00',
        '2026/11/03;MULTICHOICE DSTV PREMIUM;-929.00;67521.00',
        '2026/11/07;VIRGIN ACTIVE SA;-1390.00;66131.00',
        '2026/11/16;FINANCE CHARGES / INTEREST;-415.00;65716.00',
        '2026/11/21;GAUTRAIN SANDTON;-240.00;65476.00',
      ].join('\n'),
    };
  }

  return {
    filename: 'StandardBank_Prestige_Nov2026.csv',
    content: [
      'Standard Bank of South Africa  -  Prestige Current ****4821',
      'Date,Description,Amount,Balance',
      '2026-11-01,PRESTIGE ACC MONTHLY MANAGEMENT FEE,-330.00,34200.00',
      '2026-11-02,SASWITCH ATM CASH WITHDRAWAL FEE,-65.00,34135.00',
      '2026-11-06,HONORARIUM FEE,-180.00,33955.00',
      '2026-11-11,TAKEALOT.COM CAPE TOWN,-1699.00,32256.00',
      '2026-11-14,IB TRANSFER TO CAPITEC OWN,-6500.00,25756.00',
      '2026-11-25,SALARY REMUNERATION ACME SA,64000.00,89756.00',
    ].join('\n'),
  };
}

export function generateSampleBusinessStatementCsv(
  bank: SouthAfricanBank = 'FNB',
): {
  filename: string;
  content: string;
  businessName: string;
} {
  const businessName = 'Karoo Cloud Solutions (Pty) Ltd';
  return {
    filename: `${bank.replace(/\s+/g, '')}_Business_Current_Nov2026.csv`,
    businessName,
    content: [
      `${bank} Business Current Account  -  ${businessName} ****2041`,
      'Date,Description,Amount,Balance',
      '2026-11-01,BUSINESS CURRENT ACCOUNT MONTHLY FEE,-495.00,118400.00',
      '2026-11-02,BUSINESS ONLINE BOL SUBSCRIPTION FEE,-165.00,118235.00',
      '2026-11-05,XERO ACCOUNTING SA CLOUD SUBSCRIPTION,-725.00,117510.00',
      '2026-11-09,CURRENCY CONVERSION COMMISSION AWS EMEA,-310.00,117200.00',
      '2026-11-15,SARS EFILING VAT201 SETTLEMENT,-14200.00,103000.00',
      '2026-11-22,YOCO MERCHANT FEE POS SETTLEMENT,-185.00,102815.00',
      '2026-11-26,CLIENT RETAINER INVOICE SETTLEMENT,48500.00,151315.00',
    ].join('\n'),
  };
}

export function buildAccountFromParsed(parsed: ParsedStatementResult): {
  account: BankAccount;
  transactions: Transaction[];
} {
  const accountId = `acc-${parsed.detectedBank.toLowerCase().replace(/\s+/g, '-')}-${Date.now().toString(36)}`;
  const computedBalanceCents =
    parsed.endingBalanceCents ??
    maxCents(
      0n,
      parsed.transactions.reduce((sum, t) => sum + t.amountCents, 2_500_000n),
    );

  const account: BankAccount = {
    id: accountId,
    bank: parsed.detectedBank,
    accountName: parsed.accountName,
    accountNumberMasked: parsed.accountNumberMasked,
    accountType: parsed.accountType,
    ownership: parsed.detectedOwnership,
    businessName:
      parsed.detectedOwnership === 'business'
        ? parsed.detectedBusinessName || 'Registered Business Entity'
        : undefined,
    currency: 'ZAR',
    currentBalanceCents: computedBalanceCents,
  };

  const transactions: Transaction[] = parsed.transactions.map((t, i) => ({
    ...t,
    id: `${accountId}-tx-${i}-${t.date}`,
    accountId,
  }));

  return {account, transactions};
}
