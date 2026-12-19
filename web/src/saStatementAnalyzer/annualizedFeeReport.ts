// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {
  absCents,
  centsToDecimalString,
  divRoundCents,
  maxCents,
  mulBpsCents,
  mulRatioCents,
} from './money.ts';
import type {
  AccountOwnership,
  AccountType,
  BankAccount,
  SouthAfricanBank,
  Transaction,
} from './types.ts';

export interface FeeFreeAlternativeOption {
  id: string;
  provider: string;
  productName: string;
  targetOwnership: AccountOwnership;
  monthlyAdminFeeCents: bigint;
  eftAndDebitOrderFeeCents: bigint;
  forexMarkupNote: string;
  atmAndCashNote: string;
  creditYieldPct: number;
  bestForSummary: string;
  highlights: string[];
}

export interface AccountAnnualizedFeeRow {
  accountId: string;
  accountName: string;
  accountNumberMasked: string;
  bank: SouthAfricanBank;
  accountType: AccountType;
  ownership: AccountOwnership;
  businessName?: string;
  observedMonths: number;
  observedTotalFeesCents: bigint;
  observedDebitInterestCents: bigint;
  annualizedAdminFeesCents: bigint;
  annualizedAtmFeesCents: bigint;
  annualizedPenaltyFeesCents: bigint;
  annualizedForexFeesCents: bigint;
  annualizedServiceFeesCents: bigint;
  annualizedTotalBankFeesCents: bigint;
  annualizedDebitInterestCents: bigint;
  annualizedGrossBankingCostCents: bigint;
  annualizedCreditInterestEarnedCents: bigint;
  recommendedAlternative: FeeFreeAlternativeOption;
  estimatedAlternativeAnnualFeeCents: bigint;
  potentialAnnualFeeSavingCents: bigint;
  defaultSwitchSelected: boolean;
}

export interface AnnualizedFeeCategoryComparison {
  id: string;
  label: string;
  note: string;
  currentAnnualCents: bigint;
  feeFreeProjectedAnnualCents: bigint;
  annualSavingCents: bigint;
}

export interface AnnualizedFeeReportSummary {
  portfolioObservedMonths: number;
  totalAccountsCount: number;
  feeBearingAccountsCount: number;
  annualizedTotalBankFeesCents: bigint;
  annualizedMonthlyFeeRunRateCents: bigint;
  annualizedDebitInterestCents: bigint;
  annualizedGrossBankingCostCents: bigint;
  annualizedCreditInterestEarnedCents: bigint;
  netAnnualBankingCostAfterYieldCents: bigint;
  maxAnnualFeeFreeSavingsCents: bigint;
  fiveYearCompoundedSavingsCents: bigint; // At 7.5% p.a. SA money-market yield
  categoryComparisons: AnnualizedFeeCategoryComparison[];
  accountRows: AccountAnnualizedFeeRow[];
  alternativesCatalog: FeeFreeAlternativeOption[];
}

export const SA_FEE_FREE_ALTERNATIVES: FeeFreeAlternativeOption[] = [
  {
    id: 'alt-bank-zero-personal',
    provider: 'Bank Zero',
    productName: 'Bank Zero Personal Cheque',
    targetOwnership: 'personal',
    monthlyAdminFeeCents: 0n,
    eftAndDebitOrderFeeCents: 0n,
    forexMarkupNote: '1.0% transparent Mastercard FX (vs 2.75% legacy)',
    atmAndCashNote: 'R 2.00 retail till cashback; R 9/R1,000 domestic ATM',
    creditYieldPct: 6.75,
    bestForSummary:
      'Eliminating R 330-R 635/mo private/prestige admin bundles & forex markups',
    highlights: [
      'R 0 monthly account administration fee',
      'R 0 debit orders, EFTs, and digital payment notifications',
      'Patented card-number protection for online subscriptions',
    ],
  },
  {
    id: 'alt-tymebank-everyday',
    provider: 'TymeBank',
    productName: 'TymeBank EveryDay Transactional',
    targetOwnership: 'personal',
    monthlyAdminFeeCents: 0n,
    eftAndDebitOrderFeeCents: 0n,
    forexMarkupNote: '2.0% international POS conversion',
    atmAndCashNote: 'Free Pick n Pay / Boxer till withdrawals; R 0 EFTs',
    creditYieldPct: 7.0,
    bestForSummary:
      'Day-to-day groceries, debit orders, and GoalSave pockets at R 0 monthly fee',
    highlights: [
      'R 0 monthly maintenance fee & free local EFTs',
      'Up to 10% p.a. on linked GoalSave notice pockets',
      'Eliminates SASWITCH ATM surcharges via retail till-points',
    ],
  },
  {
    id: 'alt-fnb-easy-zero',
    provider: 'FNB / Standard Bank PAYT',
    productName: 'Easy Zero / Basic Pay-As-You-Transact',
    targetOwnership: 'personal',
    monthlyAdminFeeCents: 0n,
    eftAndDebitOrderFeeCents: 350n,
    forexMarkupNote: '2.75% standard card FX (pair with Shyft wallet)',
    atmAndCashNote: 'R 2.00 retail till cashback; standard ATM tiers',
    creditYieldPct: 2.5,
    bestForSummary:
      'Keeping an existing big-4 SA bank profile while dropping R 355+/mo bundle fees',
    highlights: [
      'R 0 monthly base administration charge',
      'Retains big-4 branch & digital app ecosystem access',
      'Ideal downgrade tier for secondary or backup current accounts',
    ],
  },
  {
    id: 'alt-bank-zero-business',
    provider: 'Bank Zero',
    productName: 'Bank Zero Business Account ((Pty) Ltd & CC)',
    targetOwnership: 'business',
    monthlyAdminFeeCents: 0n,
    eftAndDebitOrderFeeCents: 0n,
    forexMarkupNote: '1.0% international SaaS card markup (Xero, AWS, M365)',
    atmAndCashNote: 'Digital-first commercial treasury; R 0 batch EFTs',
    creditYieldPct: 7.25,
    bestForSummary:
      'Replacing R 495/mo Business Current + R 155/mo Business Online (BOL) fees',
    highlights: [
      'R 0 monthly business account fee & R 0 Business Online subscription',
      'Multi-level payment Dual-Approval chains included free',
      'Direct Xero accounting feed & low-FX virtual/corporate cards',
    ],
  },
  {
    id: 'alt-fnb-first-business-zero',
    provider: 'FNB Business',
    productName: 'First Business Zero Account',
    targetOwnership: 'business',
    monthlyAdminFeeCents: 0n,
    eftAndDebitOrderFeeCents: 0n,
    forexMarkupNote: 'Standard commercial FX tiers',
    atmAndCashNote: 'Branch & Cash@Till deposit support for SMEs',
    creditYieldPct: 5.5,
    bestForSummary:
      'Zero-monthly-fee SME transactional banking with SARS eFiling integration',
    highlights: [
      'R 0 monthly account fee for South African (Pty) Ltd & sole proprietors',
      'Free unlimited card swipes & SARS eFiling payment approvals',
      'Eliminates fixed monthly commercial ledger maintenance fees',
    ],
  },
];

/**
 * Computes 5-year compounded value of annual fee savings reinvested at an annual yield rate (default 7.5% p.a.)
 * using integer minor-unit arithmetic.
 */
export function computeCompoundedFeeRetention(
  annualSavingCents: bigint,
  years = 5,
  annualYieldRate = 0.075,
): bigint {
  if (annualSavingCents <= 0n || years <= 0) return 0n;
  let balanceCents = 0n;
  const monthlySavingCents = divRoundCents(annualSavingCents, 12n);
  const annualYieldBps = BigInt(Math.round(annualYieldRate * 10_000));
  const totalMonths = years * 12;
  for (let m = 0; m < totalMonths; m++) {
    const withContribution = balanceCents + monthlySavingCents;
    balanceCents = mulRatioCents(withContribution, 120_000n + annualYieldBps, 120_000n);
  }
  return balanceCents;
}

function selectBestFeeFreeAlternative(
  account: BankAccount,
  annualizedForexFeesCents: bigint,
  annualizedAtmFeesCents: bigint,
): FeeFreeAlternativeOption {
  const ownership = account.ownership ?? 'personal';
  if (ownership === 'business') {
    return SA_FEE_FREE_ALTERNATIVES.find(
      (a) => a.id === 'alt-bank-zero-business',
    )!;
  }

  if (annualizedForexFeesCents >= 25_000n || account.currentBalanceCents >= 5_000_000n) {
    return SA_FEE_FREE_ALTERNATIVES.find(
      (a) => a.id === 'alt-bank-zero-personal',
    )!;
  }

  if (annualizedAtmFeesCents >= 10_000n) {
    return SA_FEE_FREE_ALTERNATIVES.find(
      (a) => a.id === 'alt-tymebank-everyday',
    )!;
  }

  return SA_FEE_FREE_ALTERNATIVES.find((a) => a.id === 'alt-fnb-easy-zero')!;
}

/**
 * Aggregates all banking fees across all provided accounts, projects 12-month annualized
 * banking expenditure, and benchmarks each account against fee-free (R 0/mo) South African
 * banking alternatives.
 */
export function computeAnnualizedFeeReport(
  accounts: BankAccount[],
  transactions: Transaction[],
  selectedSwitchAccountIds?: Record<string, boolean>,
): AnnualizedFeeReportSummary {
  const allMonthsSet = new Set<string>();
  for (const tx of transactions) {
    if (tx.date && tx.date.length >= 7) {
      allMonthsSet.add(tx.date.slice(0, 7));
    }
  }
  const portfolioObservedMonths = Math.max(1, allMonthsSet.size);

  let totalAnnAdminCents = 0n;
  let totalAnnAtmCents = 0n;
  let totalAnnPenaltyCents = 0n;
  let totalAnnForexCents = 0n;
  let totalAnnServiceCents = 0n;
  let totalAnnDebitInterestCents = 0n;
  let totalAnnCreditInterestCents = 0n;

  let switchedProjAdminCents = 0n;
  let switchedProjAtmCents = 0n;
  let switchedProjPenaltyCents = 0n;
  let switchedProjForexCents = 0n;
  let switchedProjServiceCents = 0n;

  const accountRows: AccountAnnualizedFeeRow[] = accounts.map((acc) => {
    const accTxs = transactions.filter((t) => t.accountId === acc.id);
    const accMonthsSet = new Set(accTxs.map((t) => t.date.slice(0, 7)));
    const observedMonths = Math.max(
      1,
      accMonthsSet.size || portfolioObservedMonths,
    );
    const monthsBig = BigInt(observedMonths);

    let obsAdminCents = 0n;
    let obsAtmCents = 0n;
    let obsPenaltyCents = 0n;
    let obsForexCents = 0n;
    let obsServiceCents = 0n;
    let obsDebitIntCents = 0n;
    let obsCreditIntCents = 0n;

    const adminByMonth = new Map<string, bigint>();

    for (const tx of accTxs) {
      if (tx.correlatedTransferId || tx.category === 'Inter-Account Transfer') {
        continue;
      }
      if (tx.amountCents < 0n) {
        const abs = absCents(tx.amountCents);
        if (tx.category === 'Bank Fees') {
          switch (tx.feeSubType) {
            case 'Monthly Admin Fee': {
              obsAdminCents += abs;
              const ym = tx.date.slice(0, 7);
              adminByMonth.set(ym, (adminByMonth.get(ym) ?? 0n) + abs);
              break;
            }
            case 'Out-of-Bundle ATM / SASWITCH':
              obsAtmCents += abs;
              break;
            case 'Penalty / Honorarium':
              obsPenaltyCents += abs;
              break;
            case 'International / Forex Fee':
              obsForexCents += abs;
              break;
            default:
              obsServiceCents += abs;
              break;
          }
        } else if (
          tx.category === 'Interest & Finance' ||
          tx.feeSubType === 'Debit / Overdraft Interest'
        ) {
          obsDebitIntCents += abs;
        }
      } else if (tx.feeSubType === 'Credit Interest Earned') {
        obsCreditIntCents += tx.amountCents;
      }
    }

    const sortedAdminMonths = Array.from(adminByMonth.keys()).sort();
    const latestMonthAdminCents =
      sortedAdminMonths.length > 0
        ? (adminByMonth.get(sortedAdminMonths[sortedAdminMonths.length - 1]) ?? 0n)
        : 0n;
    const scaledObsAdminCents = mulRatioCents(obsAdminCents, 12n, monthsBig);
    const annualizedAdminFeesCents =
      latestMonthAdminCents > 0n
        ? maxCents(scaledObsAdminCents, latestMonthAdminCents * 12n)
        : scaledObsAdminCents;

    const annualizedAtmFeesCents = mulRatioCents(obsAtmCents, 12n, monthsBig);
    const annualizedPenaltyFeesCents = mulRatioCents(obsPenaltyCents, 12n, monthsBig);
    const annualizedForexFeesCents = mulRatioCents(obsForexCents, 12n, monthsBig);
    const annualizedServiceFeesCents = mulRatioCents(obsServiceCents, 12n, monthsBig);

    const annualizedTotalBankFeesCents =
      annualizedAdminFeesCents +
      annualizedAtmFeesCents +
      annualizedPenaltyFeesCents +
      annualizedForexFeesCents +
      annualizedServiceFeesCents;
    const annualizedDebitInterestCents = mulRatioCents(obsDebitIntCents, 12n, monthsBig);
    const annualizedGrossBankingCostCents =
      annualizedTotalBankFeesCents + annualizedDebitInterestCents;
    const annualizedCreditInterestEarnedCents = mulRatioCents(obsCreditIntCents, 12n, monthsBig);

    const recommendedAlternative = selectBestFeeFreeAlternative(
      acc,
      annualizedForexFeesCents,
      annualizedAtmFeesCents,
    );

    const altAdminCents = recommendedAlternative.monthlyAdminFeeCents * 12n;
    const altAtmCents = mulBpsCents(annualizedAtmFeesCents, 1500); // 15% residual
    const altPenaltyCents = 0n;
    const altForexCents = mulBpsCents(annualizedForexFeesCents, 3600); // 36% residual
    const altServiceCents = 0n;

    const estimatedAlternativeAnnualFeeCents =
      altAdminCents + altAtmCents + altPenaltyCents + altForexCents + altServiceCents;

    const potentialAnnualFeeSavingCents = maxCents(
      0n,
      annualizedTotalBankFeesCents - estimatedAlternativeAnnualFeeCents,
    );

    const defaultSwitchSelected = potentialAnnualFeeSavingCents > 0n;
    const isSwitchActive =
      selectedSwitchAccountIds !== undefined
        ? (selectedSwitchAccountIds[acc.id] ?? defaultSwitchSelected)
        : defaultSwitchSelected;

    totalAnnAdminCents += annualizedAdminFeesCents;
    totalAnnAtmCents += annualizedAtmFeesCents;
    totalAnnPenaltyCents += annualizedPenaltyFeesCents;
    totalAnnForexCents += annualizedForexFeesCents;
    totalAnnServiceCents += annualizedServiceFeesCents;
    totalAnnDebitInterestCents += annualizedDebitInterestCents;
    totalAnnCreditInterestCents += annualizedCreditInterestEarnedCents;

    if (isSwitchActive && potentialAnnualFeeSavingCents > 0n) {
      switchedProjAdminCents += altAdminCents;
      switchedProjAtmCents += altAtmCents;
      switchedProjPenaltyCents += altPenaltyCents;
      switchedProjForexCents += altForexCents;
      switchedProjServiceCents += altServiceCents;
    } else {
      switchedProjAdminCents += annualizedAdminFeesCents;
      switchedProjAtmCents += annualizedAtmFeesCents;
      switchedProjPenaltyCents += annualizedPenaltyFeesCents;
      switchedProjForexCents += annualizedForexFeesCents;
      switchedProjServiceCents += annualizedServiceFeesCents;
    }

    return {
      accountId: acc.id,
      accountName: acc.accountName,
      accountNumberMasked: acc.accountNumberMasked,
      bank: acc.bank,
      accountType: acc.accountType,
      ownership: acc.ownership ?? 'personal',
      businessName: acc.businessName,
      observedMonths,
      observedTotalFeesCents:
        obsAdminCents + obsAtmCents + obsPenaltyCents + obsForexCents + obsServiceCents,
      observedDebitInterestCents: obsDebitIntCents,
      annualizedAdminFeesCents,
      annualizedAtmFeesCents,
      annualizedPenaltyFeesCents,
      annualizedForexFeesCents,
      annualizedServiceFeesCents,
      annualizedTotalBankFeesCents,
      annualizedDebitInterestCents,
      annualizedGrossBankingCostCents,
      annualizedCreditInterestEarnedCents,
      recommendedAlternative,
      estimatedAlternativeAnnualFeeCents,
      potentialAnnualFeeSavingCents,
      defaultSwitchSelected,
    };
  });

  accountRows.sort((a, b) => {
    if (b.annualizedTotalBankFeesCents !== a.annualizedTotalBankFeesCents) {
      return b.annualizedTotalBankFeesCents > a.annualizedTotalBankFeesCents ? 1 : -1;
    }
    if (b.annualizedDebitInterestCents !== a.annualizedDebitInterestCents) {
      return b.annualizedDebitInterestCents > a.annualizedDebitInterestCents ? 1 : -1;
    }
    return 0;
  });

  const annualizedTotalBankFeesCents =
    totalAnnAdminCents +
    totalAnnAtmCents +
    totalAnnPenaltyCents +
    totalAnnForexCents +
    totalAnnServiceCents;
  const annualizedDebitInterestCents = totalAnnDebitInterestCents;
  const annualizedGrossBankingCostCents =
    annualizedTotalBankFeesCents + annualizedDebitInterestCents;
  const annualizedCreditInterestEarnedCents = totalAnnCreditInterestCents;

  const projectedFeeFreeTotalCents =
    switchedProjAdminCents +
    switchedProjAtmCents +
    switchedProjPenaltyCents +
    switchedProjForexCents +
    switchedProjServiceCents;

  const maxAnnualFeeFreeSavingsCents = maxCents(
    0n,
    annualizedTotalBankFeesCents - projectedFeeFreeTotalCents,
  );

  const categoryComparisons: AnnualizedFeeCategoryComparison[] = [
    {
      id: 'admin-bundles',
      label: 'Monthly Account Admin & BOL Bundles',
      note: 'Prestige, Private Suite, Business Current & Business Online base fees',
      currentAnnualCents: totalAnnAdminCents,
      feeFreeProjectedAnnualCents: switchedProjAdminCents,
      annualSavingCents: maxCents(0n, totalAnnAdminCents - switchedProjAdminCents),
    },
    {
      id: 'forex-swift',
      label: 'International Forex & SWIFT Commissions',
      note: '2.75% legacy currency markups vs. 1.0% transparent card FX',
      currentAnnualCents: totalAnnForexCents,
      feeFreeProjectedAnnualCents: switchedProjForexCents,
      annualSavingCents: maxCents(0n, totalAnnForexCents - switchedProjForexCents),
    },
    {
      id: 'penalties-honorarium',
      label: 'Unpaid Debit & Honorarium Penalties',
      note: 'Eliminated via post-payroll mandate alignment & real-time balance alerts',
      currentAnnualCents: totalAnnPenaltyCents,
      feeFreeProjectedAnnualCents: switchedProjPenaltyCents,
      annualSavingCents: maxCents(0n, totalAnnPenaltyCents - switchedProjPenaltyCents),
    },
    {
      id: 'atm-saswitch',
      label: 'Out-of-Bundle ATM & SASWITCH Surcharges',
      note: 'Replaced with R 0-R 2 retail till-point cashback (Checkers / Pick n Pay)',
      currentAnnualCents: totalAnnAtmCents,
      feeFreeProjectedAnnualCents: switchedProjAtmCents,
      annualSavingCents: maxCents(0n, totalAnnAtmCents - switchedProjAtmCents),
    },
    {
      id: 'service-linkage',
      label: 'Rewards Linkage, Batch EFT & RTC Fees',
      note: 'uCount/eBucks linkage, payroll batch & immediate payment fees',
      currentAnnualCents: totalAnnServiceCents,
      feeFreeProjectedAnnualCents: switchedProjServiceCents,
      annualSavingCents: maxCents(0n, totalAnnServiceCents - switchedProjServiceCents),
    },
  ];

  return {
    portfolioObservedMonths,
    totalAccountsCount: accounts.length,
    feeBearingAccountsCount: accountRows.filter(
      (r) => r.annualizedTotalBankFeesCents > 0n,
    ).length,
    annualizedTotalBankFeesCents,
    annualizedMonthlyFeeRunRateCents: divRoundCents(annualizedTotalBankFeesCents, 12n),
    annualizedDebitInterestCents,
    annualizedGrossBankingCostCents,
    annualizedCreditInterestEarnedCents,
    netAnnualBankingCostAfterYieldCents:
      annualizedGrossBankingCostCents - annualizedCreditInterestEarnedCents,
    maxAnnualFeeFreeSavingsCents,
    fiveYearCompoundedSavingsCents: computeCompoundedFeeRetention(
      maxAnnualFeeFreeSavingsCents,
      5,
      0.075,
    ),
    categoryComparisons,
    accountRows,
    alternativesCatalog: SA_FEE_FREE_ALTERNATIVES,
  };
}

export function buildAnnualizedFeeReportCsv(
  summary: AnnualizedFeeReportSummary,
): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines: string[] = [
    'ZARVAULT ANNUALIZED BANKING FEE & FEE-FREE ALTERNATIVES REPORT',
    `Generated Date,${new Date().toISOString().slice(0, 10)}`,
    `Accounts Aggregated,${summary.totalAccountsCount}`,
    `Annualized Pure Banking Fees (ZAR),${centsToDecimalString(summary.annualizedTotalBankFeesCents)}`,
    `Annualized Debit & Overdraft Interest (ZAR),${centsToDecimalString(summary.annualizedDebitInterestCents)}`,
    `Total Yearly Cost of Banking (ZAR),${centsToDecimalString(summary.annualizedGrossBankingCostCents)}`,
    `Potential Yearly Savings via Fee-Free Alternatives (ZAR),${centsToDecimalString(summary.maxAnnualFeeFreeSavingsCents)}`,
    `5-Year Compounded Fee Retention at 7.5% (ZAR),${centsToDecimalString(summary.fiveYearCompoundedSavingsCents)}`,
    '',
    'ACCOUNT-BY-ACCOUNT ANNUALIZED FEE BENCHMARK',
    [
      'Bank',
      'Account Name',
      'Masked Number',
      'Profile',
      'Annualized Admin Fees (ZAR)',
      'Annualized Usage/FX/Penalty Fees (ZAR)',
      'Total Annualized Bank Fees (ZAR)',
      'Annualized Debit Interest (ZAR)',
      'Recommended Fee-Free Alternative',
      'Alternative Est. Annual Fee (ZAR)',
      'Potential Annual Fee Saving (ZAR)',
    ]
      .map(esc)
      .join(','),
  ];

  for (const row of summary.accountRows) {
    const usageFeesCents =
      row.annualizedTotalBankFeesCents - row.annualizedAdminFeesCents;
    lines.push(
      [
        row.bank,
        row.accountName,
        row.accountNumberMasked,
        row.ownership === 'business'
          ? `Business (${row.businessName ?? 'Entity'})`
          : 'Personal',
        centsToDecimalString(row.annualizedAdminFeesCents),
        centsToDecimalString(usageFeesCents),
        centsToDecimalString(row.annualizedTotalBankFeesCents),
        centsToDecimalString(row.annualizedDebitInterestCents),
        `${row.recommendedAlternative.provider}  -  ${row.recommendedAlternative.productName}`,
        centsToDecimalString(row.estimatedAlternativeAnnualFeeCents),
        centsToDecimalString(row.potentialAnnualFeeSavingCents),
      ]
        .map(esc)
        .join(','),
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
