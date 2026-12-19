// SPDX-License-Identifier: AGPL-3.0-only
// Unit tests for harvested ZarVault Offline SA Bank Statement Analyzer inside Budget App.

import { describe, expect, test } from 'bun:test';
import {
  analyzePortfolio,
  buildAccountFromParsed,
  computeAnnualizedFeeReport,
  generateSampleStatementCsv,
  parseBankStatementText,
  SEED_ACCOUNTS,
  SEED_TRANSACTIONS,
} from './index.ts';
import {
  buildExportCsvFromAnalyzer,
  convertStatementTxToLedgerTx,
  createInitialStatementAnalyzerState,
  loadSampleBankIntoState,
  SA_BANKS,
} from '../ui/statement-analyzer-view.ts';

describe('saStatementAnalyzer (harvested from ZarVault)', () => {
  test('parses sample CSV statements across all 8 supported SA banks in bigint ZAR cents', () => {
    for (const bank of SA_BANKS) {
      const sample = generateSampleStatementCsv(bank);
      const parsed = parseBankStatementText(sample.content, { filename: sample.filename, overrideBank: bank });
      expect(parsed.transactions.length).toBeGreaterThan(0);
      expect(typeof parsed.transactions[0]!.amountCents).toBe('bigint');
      const built = buildAccountFromParsed(parsed);
      expect(built.account.bank).toBe(bank);
    }
  });

  test('computes portfolio analytics and annualized bank fee audit on seed dataset', () => {
    const analysis = analyzePortfolio(SEED_ACCOUNTS, SEED_TRANSACTIONS, 'ALL', 'ALL');
    expect(analysis.filteredTransactions.length).toBeGreaterThan(0);
    expect(analysis.categoryBreakdown.length).toBeGreaterThan(0);
    expect(analysis.totals.totalInflowCents).toBeGreaterThan(0n);

    const fees = computeAnnualizedFeeReport(SEED_ACCOUNTS, SEED_TRANSACTIONS);
    expect(fees.totalAccountsCount).toBe(SEED_ACCOUNTS.length);
    expect(fees.maxAnnualFeeFreeSavingsCents).toBeGreaterThanOrEqual(0n);
  });

  test('converts statement rows into Budget App LedgerTx preserving exact bigint cents', () => {
    const state = loadSampleBankIntoState(createInitialStatementAnalyzerState(), 'FNB');
    const converted = convertStatementTxToLedgerTx(state.transactions, state.accounts);
    expect(converted.length).toBeGreaterThan(0);
    for (const row of converted) {
      expect(typeof row.amountCents).toBe('bigint');
      expect(row.amountCents).toBeGreaterThan(0n);
      expect(row.id.startsWith('sa-stmt-')).toBe(true);
    }
    const csv = buildExportCsvFromAnalyzer(state);
    expect(csv.split('\n').length).toBeGreaterThan(1);
  });
});
