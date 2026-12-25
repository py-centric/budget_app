import { describe, expect, test } from 'bun:test';
import { createTransaction } from './ledger.ts';
import { createDefaultUtilitiesConfig, parseVaultFromJson, serializeVaultToJson } from './vault-io.ts';
import {
  calculateProvisionalTaxReserve,
  calculateSarsPaye,
  calculateVatBreakdown,
  defaultAutoTaxSettings,
  deleteTransactionWithLinkedTax,
  linkedTaxTxId,
  summarizeSarsMonth,
  syncLinkedAutoTaxTransactions,
} from './tax-engine.ts';

describe('Auto-Tax, VAT & SARS PAYE engine', () => {
  test('calculates exact VAT exclusive and inclusive amounts in BigInt cents', () => {
    const excl = calculateVatBreakdown(1_000_000n, 1500, 'exclusive');
    expect(excl.netCents).toBe(1_000_000n);
    expect(excl.vatCents).toBe(150_000n);
    expect(excl.grossCents).toBe(1_150_000n);

    const incl = calculateVatBreakdown(1_150_000n, 1500, 'inclusive');
    expect(incl.grossCents).toBe(1_150_000n);
    expect(incl.vatCents).toBe(150_000n);
    expect(incl.netCents).toBe(1_000_000n);
  });

  test('auto-creates linked VAT and provisional tax expenses on VAT-applicable income', () => {
    const settings = {
      ...defaultAutoTaxSettings('business'),
      vatMode: 'inclusive' as const,
      incomeTaxReserveBps: 2700,
    };
    const income = createTransaction(
      {
        date: '2026-12-10',
        description: 'Client Retainer Invoice',
        category: 'Income',
        type: 'income',
        amountCents: 1_150_000n,
        account: 'Business Cheque',
        vatApplicable: true,
        vatMode: 'inclusive',
        vatRateBps: 1500,
      },
      'inc-1',
    );

    const synced = syncLinkedAutoTaxTransactions([], income, settings);
    expect(synced.length).toBe(3);

    const vatTx = synced.find((t) => t.id === linkedTaxTxId('inc-1', 'output_vat'));
    expect(vatTx).toBeDefined();
    expect(vatTx!.amountCents).toBe(150_000n);
    expect(vatTx!.category).toBe('Tax & SARS');
    expect(vatTx!.parentTxId).toBe('inc-1');

    const provTx = synced.find((t) => t.id === linkedTaxTxId('inc-1', 'provisional_tax'));
    expect(provTx).toBeDefined();
    expect(provTx!.amountCents).toBe(calculateProvisionalTaxReserve(1_000_000n, 2700));
    expect(provTx!.amountCents).toBe(270_000n);
  });

  test('updates and removes linked tax expenses when parent changes or is deleted', () => {
    const settings = defaultAutoTaxSettings('business');
    const income = createTransaction(
      {
        date: '2026-12-12',
        description: 'Advisory Fee',
        category: 'Income',
        type: 'income',
        amountCents: 1_150_000n,
        account: 'Business Cheque',
        vatApplicable: true,
        vatMode: 'inclusive',
        vatRateBps: 1500,
      },
      'inc-2',
    );

    let ledger = syncLinkedAutoTaxTransactions([], income, settings);
    expect(ledger.length).toBe(2);

    const updated = { ...income, amountCents: 2_300_000n };
    ledger = syncLinkedAutoTaxTransactions(ledger, updated, settings);
    expect(ledger.length).toBe(2);
    expect(ledger.find((t) => t.id === linkedTaxTxId('inc-2', 'output_vat'))?.amountCents).toBe(300_000n);

    const cleared = { ...updated, vatApplicable: false };
    ledger = syncLinkedAutoTaxTransactions(ledger, cleared, settings);
    expect(ledger.length).toBe(1);

    ledger = syncLinkedAutoTaxTransactions(ledger, updated, settings);
    expect(ledger.length).toBe(2);
    const deleted = deleteTransactionWithLinkedTax(ledger, 'inc-2');
    expect(deleted.transactions.length).toBe(0);
    expect(deleted.removedLinkedCount).toBe(1);
  });

  test('computes SARS PAYE, capped UIF, SDL and links salary tax rows', () => {
    const low = calculateSarsPaye(1_000_000n, 0n, true);
    expect(low.monthlyPayeCents).toBe(36_375n); // (120k*0.18 - 17,235)/12 = 4,365/12 = 363.75
    expect(low.employeeUifCents).toBe(10_000n);
    expect(low.employerSdlCents).toBe(10_000n);

    const belowThreshold = calculateSarsPaye(790_000n, 0n, true);
    expect(belowThreshold.monthlyPayeCents).toBe(0n);
    expect(belowThreshold.employeeUifCents).toBe(7_900n);

    const mid = calculateSarsPaye(3_500_000n, 0n, true);
    expect(mid.employeeUifCents).toBe(17_712n); // UIF monthly cap R177.12
    expect(mid.employerUifCents).toBe(17_712n);
    expect(mid.employerSdlCents).toBe(35_000n);
    expect(mid.monthlyPayeCents).toBeGreaterThan(500_000n);

    const salary = createTransaction(
      {
        date: '2026-12-25',
        description: 'December Payroll - Engineer',
        category: 'Other',
        type: 'expense',
        amountCents: 3_500_000n,
        account: 'Business Cheque',
        isSalaryPayment: true,
      },
      'sal-1',
    );
    const synced = syncLinkedAutoTaxTransactions([], salary, defaultAutoTaxSettings('business'));
    expect(synced.find((t) => t.id === linkedTaxTxId('sal-1', 'paye'))?.amountCents).toBe(mid.monthlyPayeCents);
    expect(synced.find((t) => t.id === linkedTaxTxId('sal-1', 'uif_sdl'))?.amountCents).toBe(
      mid.employeeUifCents + mid.employerUifCents + mid.employerSdlCents,
    );
  });

  test('summarizes monthly SARS Net VAT payable and refund credits accurately', () => {
    const settings = defaultAutoTaxSettings('business');
    const income = createTransaction(
      {
        date: '2026-12-05',
        description: 'Project Milestone',
        category: 'Income',
        type: 'income',
        amountCents: 1_150_000n,
        account: 'Business Cheque',
        vatApplicable: true,
        vatMode: 'inclusive',
        vatRateBps: 1500,
      },
      'inc-sum',
    );
    const laptop = createTransaction(
      {
        date: '2026-12-08',
        description: 'Dev Laptop',
        category: 'Other',
        type: 'expense',
        amountCents: 2_300_000n,
        account: 'Business Card',
        inputVatCents: 300_000n,
      },
      'exp-vat',
    );
    const ledger = syncLinkedAutoTaxTransactions([laptop], income, settings);
    const summary = summarizeSarsMonth(ledger, '2026-12', settings);
    expect(summary.outputVatCents).toBe(150_000n);
    expect(summary.inputVatCents).toBe(300_000n);
    expect(summary.netVatPayableCents).toBe(-150_000n); // SARS refund credit
  });

  test('round-trips auto-tax metadata in serialized vault JSON', () => {
    const settings = defaultAutoTaxSettings('business');
    const income = createTransaction(
      {
        date: '2026-12-09',
        description: 'SaaS Billing',
        category: 'Income',
        type: 'income',
        amountCents: 1_150_000n,
        account: 'Business Cheque',
        vatApplicable: true,
        vatMode: 'inclusive',
        vatRateBps: 1500,
      },
      'inc-rt',
    );
    const salary = createTransaction(
      {
        date: '2026-12-25',
        description: 'Payroll Run',
        category: 'Other',
        type: 'expense',
        amountCents: 2_000_000n,
        account: 'Business Cheque',
        isSalaryPayment: true,
        preTaxPensionCents: 100_000n,
        inputVatCents: 0n,
      },
      'sal-rt',
    );
    const txs = syncLinkedAutoTaxTransactions([salary], income, settings);
    const json = serializeVaultToJson({
      transactions: txs,
      limits: [],
      stokvel: { name: 'Circle', monthlyTargetCents: 0n, members: [], contributions: [], payouts: [] },
      utilities: createDefaultUtilitiesConfig(),
    });
    const parsed = parseVaultFromJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.transactions.find((t) => t.id === 'inc-rt')?.vatApplicable).toBe(true);
    expect(parsed.state.transactions.find((t) => t.id === linkedTaxTxId('inc-rt', 'output_vat'))?.autoTaxKind).toBe('output_vat');
    expect(parsed.state.transactions.find((t) => t.id === 'sal-rt')?.preTaxPensionCents).toBe(100_000n);
  });
});
