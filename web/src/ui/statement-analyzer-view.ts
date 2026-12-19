// SPDX-License-Identifier: AGPL-3.0-only
// Offline SA Bank Statement Analyzer view harvested from PyCentric ZarVault.

import {
  analyzePortfolio,
  computeAnnualizedFeeReport,
  buildAccountFromParsed,
  generateSampleStatementCsv,
  parseBankStatementText,
  buildStandardizedLedgerCsv,
  SEED_ACCOUNTS,
  SEED_TRANSACTIONS,
  type BankAccount,
  type MerchantCategory,
  type SouthAfricanBank,
  type Transaction as StatementTx,
} from '../saStatementAnalyzer/index.ts';
import type { Category, Transaction as LedgerTx } from '../domain/ledger.ts';
import { escapeHtml, clampPct, formatZar } from './format.ts';

export interface StatementAnalyzerState {
  rawText: string;
  filename: string;
  sampleBank: SouthAfricanBank;
  accounts: BankAccount[];
  transactions: StatementTx[];
  lastNotice: string | null;
}

export const SA_BANKS: ReadonlyArray<SouthAfricanBank> = [
  'Standard Bank',
  'FNB',
  'Capitec',
  'Nedbank',
  'Absa',
  'Investec',
  'RMB',
  'Discovery Bank',
];

export function createInitialStatementAnalyzerState(): StatementAnalyzerState {
  return {
    rawText: '',
    filename: 'zarvault-seed-demo.csv',
    sampleBank: 'Standard Bank',
    accounts: [...SEED_ACCOUNTS],
    transactions: [...SEED_TRANSACTIONS],
    lastNotice: 'Loaded offline SA demo dataset (zero cloud calls). Paste or upload your own CSV/OFX statement.',
  };
}

export function mapMerchantCategoryToBudgetCategory(
  category: MerchantCategory,
  amountCents: bigint,
): Category {
  if (amountCents > 0n) return 'Income';
  switch (category) {
    case 'Groceries & Household':
      return 'Groceries';
    case 'Transport & Travel':
      return 'Transport';
    case 'Utilities & Telecoms':
      return 'Utilities';
    case 'Healthcare & Insurance':
      return 'Health';
    case 'Taxes & Municipal':
      return 'Housing';
    case 'Dining & Lifestyle':
    case 'Subscriptions & Media':
      return 'Dining';
    case 'Income & Dividends':
      return 'Income';
    default:
      return 'Other';
  }
}

export function convertStatementTxToLedgerTx(
  rows: ReadonlyArray<StatementTx>,
  accounts: ReadonlyArray<BankAccount>,
): LedgerTx[] {
  const accountMap = new Map(accounts.map((a) => [a.id, `${a.bank} ${a.accountName}`]));
  return rows
    .filter((tx) => tx.amountCents !== 0n)
    .map((tx) => {
      const isIncome = tx.amountCents > 0n;
      const absAmount = isIncome ? tx.amountCents : -tx.amountCents;
      return {
        id: `sa-stmt-${tx.id}`,
        date: tx.date,
        description: tx.normalizedMerchant || tx.description,
        category: mapMerchantCategoryToBudgetCategory(tx.category, tx.amountCents),
        type: isIncome ? 'income' : 'expense',
        amountCents: absAmount,
        account: accountMap.get(tx.accountId) ?? 'SA Imported Account',
      };
    });
}

export function loadStatementFromText(
  state: StatementAnalyzerState,
  rawText: string,
  filename: string,
  overrideBank?: SouthAfricanBank,
): StatementAnalyzerState {
  const parsed = parseBankStatementText(rawText, { filename, overrideBank });
  if (parsed.transactions.length === 0) {
    return {
      ...state,
      rawText,
      filename,
      lastNotice: 'No transactions detected. Check that your CSV/OFX has Date, Description, and Amount columns.',
    };
  }
  const built = buildAccountFromParsed(parsed);
  return {
    ...state,
    rawText,
    filename,
    accounts: [built.account],
    transactions: built.transactions,
    lastNotice: `Analyzed ${built.transactions.length} ${parsed.detectedBank} transactions 100% locally (${filename}).`,
  };
}

export function loadSampleBankIntoState(
  state: StatementAnalyzerState,
  bank: SouthAfricanBank,
): StatementAnalyzerState {
  const sample = generateSampleStatementCsv(bank);
  return loadStatementFromText(
    { ...state, sampleBank: bank },
    sample.content,
    sample.filename,
    bank,
  );
}

export function buildExportCsvFromAnalyzer(state: StatementAnalyzerState): string {
  const built = buildStandardizedLedgerCsv(
    state.accounts,
    [],
    state.transactions,
    {
      targetApp: 'excel',
      includeInternalTransfers: true,
      rowScope: 'all',
    },
  );
  return built.content;
}

export function renderStatementAnalyzerView(state: StatementAnalyzerState): string {
  const analysis = analyzePortfolio(state.accounts, state.transactions, 'ALL', 'ALL');
  const feeReport = computeAnnualizedFeeReport(state.accounts, state.transactions);
  const topCategories = analysis.categoryBreakdown.slice(0, 8);
  const maxCatVolume = topCategories.reduce(
    (max, item) => (item.totalSpendCents > max ? item.totalSpendCents : max),
    1n,
  );

  const bankOptions = SA_BANKS.map(
    (bank) =>
      `<option value="${escapeHtml(bank)}" ${bank === state.sampleBank ? 'selected' : ''}>${escapeHtml(bank)}</option>`,
  ).join('');

  const categoryRows =
    topCategories.length === 0
      ? '<p class="muted">No categorized transactions yet.</p>'
      : topCategories
          .map((cat) => {
            const pctBps = Number((cat.totalSpendCents * 10_000n) / maxCatVolume);
            const isFee = cat.category === 'Bank Fees' || cat.category === 'Interest & Finance';
            return `
              <div class="bar-row">
                <div class="bar-head">
                  <span>${escapeHtml(cat.category)} (${cat.txCount} txns)</span>
                  <span class="num">${escapeHtml(formatZar(cat.totalSpendCents))} (${cat.sharePct.toFixed(1)}%)</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill ${isFee ? 'danger' : 'brand'}" style="width:${clampPct(pctBps)}%"></div>
                </div>
              </div>
            `;
          })
          .join('');

  const feeRows = feeReport.accountRows
    .slice(0, 6)
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(row.bank)}</td>
          <td>${escapeHtml(row.accountName)}</td>
          <td class="num">${escapeHtml(formatZar(row.annualizedTotalBankFeesCents))}</td>
          <td>${escapeHtml(row.recommendedAlternative.provider)}</td>
          <td class="num positive">${escapeHtml(formatZar(row.potentialAnnualFeeSavingCents))}</td>
        </tr>
      `,
    )
    .join('');

  const txRows = analysis.filteredTransactions
    .slice(0, 12)
    .map((tx) => {
      const isIncome = tx.amountCents > 0n;
      return `
        <tr>
          <td>${escapeHtml(tx.date)}</td>
          <td>${escapeHtml(tx.normalizedMerchant || tx.description)}</td>
          <td><span class="badge">${escapeHtml(tx.category)}</span></td>
          <td class="num ${isIncome ? 'positive' : ''}">${escapeHtml(formatZar(tx.amountCents))}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <div class="kpi-grid">
      <div class="kpi-card accent">
        <div class="kpi-label"><span>Offline Privacy Engine</span><span class="badge brand">100% Local</span></div>
        <div class="kpi-value num">${analysis.filteredTransactions.length} txns</div>
        <div class="kpi-meta"><span>${state.accounts.length} account(s)</span><span>Zero cloud uploads</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Inflow</span></div>
        <div class="kpi-value num positive">${escapeHtml(formatZar(analysis.totals.totalInflowCents))}</div>
        <div class="kpi-meta"><span>External cash in</span><span>BigInt ZAR cents</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>True External Spend</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(analysis.totals.trueExternalOutflowCents))}</div>
        <div class="kpi-meta"><span>Transfers netted</span><span class="num">${analysis.correlatedTransfers.length} pair(s)</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Annualized Fee Saving</span></div>
        <div class="kpi-value num positive">${escapeHtml(formatZar(feeReport.maxAnnualFeeFreeSavingsCents))}</div>
        <div class="kpi-meta"><span>vs R0/mo SA banks</span><span class="num">5yr: ${escapeHtml(formatZar(feeReport.fiveYearCompoundedSavingsCents))}</span></div>
      </div>
    </div>

    ${
      state.lastNotice
        ? `<div class="card" style="margin-bottom:1rem;padding:0.75rem 1rem;"><span class="badge brand">ZarVault Engine</span> ${escapeHtml(state.lastNotice)}</div>`
        : ''
    }

    <div class="grid-main-aside">
      <section class="card">
        <div class="card-head">
          <div>
            <h2>Import Local SA Bank Statement (CSV / OFX)</h2>
            <p>Supports Standard Bank, FNB, Capitec, Nedbank, Absa, Investec, RMB, and Discovery Bank</p>
          </div>
          <div class="card-actions">
            <select id="sa-stmt-bank" class="input" aria-label="Sample South African bank">${bankOptions}</select>
            <button type="button" class="btn sm" data-sa-load-sample>Load Sample CSV</button>
          </div>
        </div>
        <textarea id="sa-stmt-input" class="input" rows="5" style="width:100%;font-family:monospace;" placeholder="Paste CSV or OFX statement rows here...">${escapeHtml(state.rawText)}</textarea>
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.75rem;align-items:center;">
          <button type="button" class="btn sm primary" data-sa-analyze>Analyze Statement Locally</button>
          <input id="sa-stmt-file" type="file" accept=".csv,.ofx,.txt" aria-label="Upload local SA bank statement file" />
          <button type="button" class="btn sm" data-sa-import-budget>Import to Local Budget</button>
          <button type="button" class="btn sm" data-sa-export-csv>Export Formula-Safe CSV</button>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Top Spending Categories</h2>
            <p>Offline rule + ML-lite categorization</p>
          </div>
        </div>
        ${categoryRows}
      </section>
    </div>

    <div class="grid-main-aside" style="margin-top:1rem;">
      <section class="card">
        <div class="card-head">
          <div>
            <h2>Annualized SA Bank-Fee Audit</h2>
            <p>Projected fees vs zero-monthly-fee SA alternatives (Bank Zero, TymeBank, etc.)</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Bank</th>
                <th>Account</th>
                <th class="num">Annual Fees</th>
                <th>R0/mo Alt</th>
                <th class="num">Potential Saving</th>
              </tr>
            </thead>
            <tbody>${feeRows || '<tr><td colspan="5">No fee-bearing accounts detected.</td></tr>'}</tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Categorized Preview (First 12)</h2>
            <p>Click Import to Local Budget to merge into your active workspace ledger</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Merchant</th>
                <th>Category</th>
                <th class="num">Amount</th>
              </tr>
            </thead>
            <tbody>${txRows || '<tr><td colspan="4">No transactions parsed yet.</td></tr>'}</tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}
