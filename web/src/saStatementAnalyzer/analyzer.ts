// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {
  absCents,
  divRoundCents,
  formatZarFromCents,
  maxCents,
  mulBpsCents,
  percentOfCents,
  roundCentsToStep,
} from './money.ts';
import type {
  AccountOwnership,
  BankAccount,
  BankFeeScorecard,
  CategoryBreakdownItem,
  CorrelatedTransferPair,
  FeeAuditSummary,
  MerchantCategory,
  MonthlyCashflowPoint,
  PortfolioAnalysis,
  SavingsOpportunity,
  SubscriptionInsight,
  Transaction,
} from './types.ts';

export type OwnershipFilter = 'ALL' | AccountOwnership;

export function resolveScopedAccounts(
  allAccounts: BankAccount[],
  selectedScopeId: string | 'ALL' = 'ALL',
  ownershipFilter: OwnershipFilter = 'ALL',
): BankAccount[] {
  const byOwnership =
    ownershipFilter === 'ALL'
      ? allAccounts
      : allAccounts.filter(
          (acc) => (acc.ownership ?? 'personal') === ownershipFilter,
        );

  if (selectedScopeId === 'ALL') {
    return byOwnership;
  }
  if (selectedScopeId.startsWith('BANK:')) {
    const targetBank = selectedScopeId.slice(5);
    return byOwnership.filter((acc) => acc.bank === targetBank);
  }
  return byOwnership.filter((acc) => acc.id === selectedScopeId);
}

function daysBetween(dateA: string, dateB: string): number {
  const msA = Date.parse(`${dateA}T00:00:00Z`);
  const msB = Date.parse(`${dateB}T00:00:00Z`);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return 999;
  return Math.round(Math.abs(msA - msB) / (1000 * 60 * 60 * 24));
}

function formatMonthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Number(m) - 1;
  return `${names[idx] ?? m} ${y}`;
}

export function detectCorrelatedTransfers(transactions: Transaction[]): {
  pairs: CorrelatedTransferPair[];
  annotatedTransactions: Transaction[];
} {
  const debits = transactions
    .filter((t) => t.amountCents < 0n && t.category !== 'Bank Fees' && t.category !== 'Interest & Finance')
    .sort((a, b) => a.date.localeCompare(b.date));
  const credits = transactions
    .filter(
      (t) =>
        (t.amountCents > 0n && t.category !== 'Income & Dividends') ||
        (t.amountCents > 0n &&
          /TRF|TRANSFER|OWN|INVESTEC|RMB|STD\s*BANK|STANDARD\s*BANK|CAPITEC|FNB/i.test(
            t.description,
          )),
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const usedIds = new Set<string>();
  const pairs: CorrelatedTransferPair[] = [];
  const txToPairId = new Map<string, string>();

  for (const debit of debits) {
    if (usedIds.has(debit.id)) continue;
    const absAmtCents = absCents(debit.amountCents);
    if (absAmtCents < 5_000n) continue;

    let bestCredit: Transaction | null = null;
    let bestDelta = 999;

    for (const credit of credits) {
      if (usedIds.has(credit.id)) continue;
      if (credit.accountId === debit.accountId) continue;
      if (absCents(credit.amountCents - absAmtCents) > 5n) continue;

      const delta = daysBetween(debit.date, credit.date);
      // Credit should arrive on or up to 3 days after debit (or 1 day prior due to posting timestamps)
      if (delta <= 3 && delta < bestDelta) {
        bestCredit = credit;
        bestDelta = delta;
      }
    }

    if (bestCredit) {
      const pairId = `corr-${debit.id}-${bestCredit.id}`;
      usedIds.add(debit.id);
      usedIds.add(bestCredit.id);
      txToPairId.set(debit.id, pairId);
      txToPairId.set(bestCredit.id, pairId);

      pairs.push({
        id: pairId,
        debitTxId: debit.id,
        creditTxId: bestCredit.id,
        fromAccountId: debit.accountId,
        toAccountId: bestCredit.accountId,
        amountCents: absAmtCents,
        debitDate: debit.date,
        creditDate: bestCredit.date,
        dayDelta: bestDelta,
        confidence: bestDelta === 0 ? 'Exact' : 'High',
        descriptionSummary: `${debit.description} -> ${bestCredit.description}`,
      });
    }
  }

  const annotatedTransactions = transactions.map((tx) => {
    const pairId = txToPairId.get(tx.id);
    if (!pairId) return tx;
    return {
      ...tx,
      category: 'Inter-Account Transfer' as MerchantCategory,
      correlatedTransferId: pairId,
    };
  });

  return {pairs, annotatedTransactions};
}

export function analyzeSubscriptions(transactions: Transaction[]): SubscriptionInsight[] {
  const candidates = transactions.filter(
    (t) =>
      t.amountCents < 0n &&
      !t.correlatedTransferId &&
      (t.isSubscription || t.category === 'Subscriptions & Media'),
  );

  const grouped = new Map<string, Transaction[]>();
  for (const tx of candidates) {
    const key = tx.normalizedMerchant;
    const list = grouped.get(key) ?? [];
    list.push(tx);
    grouped.set(key, list);
  }

  const insights: SubscriptionInsight[] = [];
  for (const [merchant, txs] of grouped.entries()) {
    const sorted = [...txs].sort((a, b) => a.date.localeCompare(b.date));
    const uniqueAccounts = Array.from(new Set(sorted.map((t) => t.accountId)));
    const uniqueVirtualCards = Array.from(
      new Set(sorted.map((t) => t.virtualCardId).filter((v): v is string => Boolean(v))),
    );
    const uniqueMonths = new Set(sorted.map((t) => t.date.slice(0, 7)));
    const monthDivisor = BigInt(Math.max(1, uniqueMonths.size));
    const totalSpentCents = sorted.reduce((s, t) => s + absCents(t.amountCents), 0n);
    const monthlyAverageCents = divRoundCents(totalSpentCents, monthDivisor);
    const latestAmountCents = absCents(sorted[sorted.length - 1].amountCents);
    const firstAmountCents = absCents(sorted[0].amountCents);

    // Check if two different accounts were billed in the SAME month for the same subscription
    const monthAccountPairs = new Set<string>();
    let sameMonthMultiAccount = false;
    for (const t of sorted) {
      const month = t.date.slice(0, 7);
      for (const existing of monthAccountPairs) {
        const [exMonth, exAcc] = existing.split('|');
        if (exMonth === month && exAcc !== t.accountId) {
          sameMonthMultiAccount = true;
        }
      }
      monthAccountPairs.add(`${month}|${t.accountId}`);
    }

    insights.push({
      id: `sub-${merchant.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      merchant,
      category: sorted[0].category,
      accountIds: uniqueAccounts,
      virtualCardIds: uniqueVirtualCards,
      monthlyAverageCents,
      latestAmountCents,
      annualProjectedCents: monthlyAverageCents * 12n,
      occurrences: sorted.length,
      lastChargedDate: sorted[sorted.length - 1].date,
      isDuplicateAcrossAccounts:
        sameMonthMultiAccount || (uniqueAccounts.length > 1 && sorted.length >= uniqueMonths.size + 1),
      hasPriceIncrease:
        sorted.length >= 2 &&
        latestAmountCents * 100n > firstAmountCents * 105n &&
        !sameMonthMultiAccount,
    });
  }

  return insights.sort((a, b) =>
    b.annualProjectedCents > a.annualProjectedCents
      ? 1
      : b.annualProjectedCents < a.annualProjectedCents
        ? -1
        : 0,
  );
}

export function computeFeeAudit(
  accounts: BankAccount[],
  transactions: Transaction[],
): FeeAuditSummary {
  let monthlyAdminFeesCents = 0n;
  let atmAndSaswitchFeesCents = 0n;
  let penaltyAndHonorariumFeesCents = 0n;
  let forexAndSwiftFeesCents = 0n;
  let transactionServiceFeesCents = 0n;
  let totalInterestPaidCents = 0n;
  let totalInterestEarnedCents = 0n;
  let recurringFeeCount = 0;
  let totalExternalOutflowCents = 0n;

  for (const tx of transactions) {
    if (tx.correlatedTransferId || tx.category === 'Inter-Account Transfer') continue;

    if (tx.amountCents < 0n) {
      const abs = absCents(tx.amountCents);
      if (tx.category !== 'Bank Fees' && tx.category !== 'Interest & Finance') {
        totalExternalOutflowCents += abs;
      }

      if (tx.isRecurringFee) recurringFeeCount++;

      if (tx.category === 'Bank Fees') {
        switch (tx.feeSubType) {
          case 'Monthly Admin Fee':
            monthlyAdminFeesCents += abs;
            break;
          case 'Out-of-Bundle ATM / SASWITCH':
            atmAndSaswitchFeesCents += abs;
            break;
          case 'Penalty / Honorarium':
            penaltyAndHonorariumFeesCents += abs;
            break;
          case 'International / Forex Fee':
            forexAndSwiftFeesCents += abs;
            break;
          default:
            transactionServiceFeesCents += abs;
            break;
        }
      } else if (tx.category === 'Interest & Finance' || tx.feeSubType === 'Debit / Overdraft Interest') {
        totalInterestPaidCents += abs;
      }
    } else if (tx.feeSubType === 'Credit Interest Earned') {
      totalInterestEarnedCents += tx.amountCents;
    }
  }

  const totalBankFeesCents =
    monthlyAdminFeesCents +
    atmAndSaswitchFeesCents +
    penaltyAndHonorariumFeesCents +
    forexAndSwiftFeesCents +
    transactionServiceFeesCents;

  const byAccount: BankFeeScorecard[] = accounts.map((acc) => {
    const accTxs = transactions.filter((t) => t.accountId === acc.id);
    let accAdminCents = 0n;
    let accAvoidableCents = 0n;
    let accInterestPaidCents = 0n;
    let accInterestEarnedCents = 0n;
    let accExternalOutflowCents = 0n;

    for (const tx of accTxs) {
      if (tx.correlatedTransferId || tx.category === 'Inter-Account Transfer') continue;
      if (tx.amountCents < 0n) {
        const abs = absCents(tx.amountCents);
        if (tx.category === 'Bank Fees') {
          if (tx.feeSubType === 'Monthly Admin Fee') accAdminCents += abs;
          else accAvoidableCents += abs;
        } else if (tx.category === 'Interest & Finance') {
          accInterestPaidCents += abs;
        } else {
          accExternalOutflowCents += abs;
        }
      } else if (tx.feeSubType === 'Credit Interest Earned') {
        accInterestEarnedCents += tx.amountCents;
      }
    }

    const accTotalFeesCents = accAdminCents + accAvoidableCents;
    const denominatorCents = accExternalOutflowCents + accTotalFeesCents + accInterestPaidCents;
    return {
      accountId: acc.id,
      accountName: acc.accountName,
      accountNumberMasked: acc.accountNumberMasked,
      accountType: acc.accountType,
      ownership: acc.ownership ?? 'personal',
      businessName: acc.businessName,
      bank: acc.bank,
      monthlyAdminFeesCents: accAdminCents,
      avoidableFeesCents: accAvoidableCents,
      totalFeesCents: accTotalFeesCents,
      interestPaidCents: accInterestPaidCents,
      interestEarnedCents: accInterestEarnedCents,
      externalOutflowCents: accExternalOutflowCents,
      feeRatioPct: percentOfCents(accTotalFeesCents + accInterestPaidCents, denominatorCents),
      txCount: accTxs.length,
    };
  });

  const denomAllCents = totalExternalOutflowCents + totalBankFeesCents + totalInterestPaidCents;

  return {
    totalBankFeesCents,
    totalInterestPaidCents,
    totalInterestEarnedCents,
    totalCostOfBankingCents: totalBankFeesCents + totalInterestPaidCents,
    monthlyAdminFeesCents,
    atmAndSaswitchFeesCents,
    penaltyAndHonorariumFeesCents,
    forexAndSwiftFeesCents,
    transactionServiceFeesCents,
    recurringFeeCount,
    feeAsPctOfExternalSpend: percentOfCents(
      totalBankFeesCents + totalInterestPaidCents,
      denomAllCents,
    ),
    byAccount,
  };
}

export function generateSavingsOpportunities(
  accounts: BankAccount[],
  transactions: Transaction[],
  feeAudit: FeeAuditSummary,
  subscriptions: SubscriptionInsight[],
): SavingsOpportunity[] {
  const uniqueMonths = Math.max(
    1,
    new Set(transactions.map((t) => t.date.slice(0, 7))).size,
  );
  const monthsBigInt = BigInt(uniqueMonths);
  const opportunities: SavingsOpportunity[] = [];

  // 1. Overlapping Private / Prestige Monthly Account Bundles
  const highFeeAccounts = feeAudit.byAccount.filter(
    (b) => divRoundCents(b.monthlyAdminFeesCents, monthsBigInt) >= 25_000n,
  );
  if (highFeeAccounts.length >= 2) {
    const sortedAsc = [...highFeeAccounts].sort((a, b) =>
      a.monthlyAdminFeesCents < b.monthlyAdminFeesCents
        ? -1
        : a.monthlyAdminFeesCents > b.monthlyAdminFeesCents
          ? 1
          : 0,
    );
    // Keep the highest-utility primary private account and downgrade secondary transactional bundles to pay-as-you-transact
    const redundant = sortedAsc.slice(0, sortedAsc.length - 1);
    const currentRedundantMonthlyCents = divRoundCents(
      redundant.reduce((s, a) => s + a.monthlyAdminFeesCents, 0n),
      monthsBigInt,
    );
    const replacementCostCents = BigInt(redundant.length) * 6_500n; // R 65/mo baseline
    const monthlySavingCents = maxCents(0n, currentRedundantMonthlyCents - replacementCostCents);

    if (monthlySavingCents > 5_000n) {
      opportunities.push({
        id: 'opp-bundle-consolidation',
        title: `Consolidate ${highFeeAccounts.length} Overlapping Private & Prestige Account Bundles`,
        type: 'Bundle Consolidation',
        description: `You are paying full monthly private/prestige administration bundles across ${highFeeAccounts.map((a) => a.bank).join(', ')}. Downgrading secondary transactional accounts to Pay-As-You-Transact eliminates duplicate base bundle fees.`,
        monthlySavingCents,
        annualSavingCents: monthlySavingCents * 12n,
        affectedAccountIds: redundant.map((r) => r.accountId),
        recommendation: `Retain one primary private banking suite and switch ${redundant.map((r) => r.accountName).join(' & ')} to a zero/low-monthly-fee transactional tier.`,
      });
    }
  }

  // 2. Avoidable SASWITCH ATM & Penalty / Honorarium Fees
  const avoidablePoolCents =
    feeAudit.atmAndSaswitchFeesCents + feeAudit.penaltyAndHonorariumFeesCents;
  if (avoidablePoolCents > 0n) {
    const monthlySavingCents = divRoundCents(avoidablePoolCents, monthsBigInt);
    const affected = Array.from(
      new Set(
        transactions
          .filter(
            (t) =>
              t.feeSubType === 'Out-of-Bundle ATM / SASWITCH' ||
              t.feeSubType === 'Penalty / Honorarium',
          )
          .map((t) => t.accountId),
      ),
    );
    opportunities.push({
      id: 'opp-avoidable-penalties-atm',
      title: 'Eliminate SASWITCH ATM & Honorarium Penalty Charges',
      type: 'Avoidable Penalties & ATM',
      description: `${formatZarFromCents(avoidablePoolCents)} was lost to out-of-network SASWITCH cash withdrawals and unpaid/honorarium penalty fees over ${uniqueMonths} month(s).`,
      monthlySavingCents,
      annualSavingCents: monthlySavingCents * 12n,
      affectedAccountIds: affected,
      recommendation:
        'Align debit order collection dates to the 1st/26th post-payroll and use retail till-point cashback (Checkers/Pick n Pay) instead of third-party SASWITCH ATMs.',
    });
  }

  // 3. Cross-Account Overdraft / Debit Interest Arbitrage
  if (feeAudit.totalInterestPaidCents > 0n) {
    const totalPositiveLiquidityCents = accounts
      .filter((a) => a.currentBalanceCents > 1_500_000n)
      .reduce((s, a) => s + a.currentBalanceCents, 0n);
    if (totalPositiveLiquidityCents > 2_000_000n) {
      const monthlySavingCents = divRoundCents(feeAudit.totalInterestPaidCents, monthsBigInt);
      const interestAccounts = feeAudit.byAccount
        .filter((a) => a.interestPaidCents > 0n)
        .map((a) => a.accountId);
      opportunities.push({
        id: 'opp-interest-arbitrage',
        title: 'Offset High-Rate Overdraft Interest with Idle Cross-Account Liquidity',
        type: 'Interest Arbitrage',
        description: `You paid ${formatZarFromCents(feeAudit.totalInterestPaidCents)} in debit/facility interest (~18.25% p.a.) while holding ${formatZarFromCents(totalPositiveLiquidityCents, {decimals: 0})} in positive balances across linked accounts earning lower credit yields.`,
        monthlySavingCents,
        annualSavingCents: monthlySavingCents * 12n,
        affectedAccountIds: interestAccounts,
        recommendation:
          'Sweep surplus cash from low-yield transactional balances to zero out revolving credit/overdraft facilities before month-end interest capitalisation.',
      });
    }
  }

  // 4. Duplicate Subscriptions Across Cards
  const duplicateSubs = subscriptions.filter((s) => s.isDuplicateAcrossAccounts);
  for (const dup of duplicateSubs) {
    const singleCardMonthlyCents = divRoundCents(
      dup.monthlyAverageCents,
      BigInt(Math.max(1, dup.accountIds.length)),
    );
    const monthlySavingCents = dup.monthlyAverageCents - singleCardMonthlyCents;
    if (monthlySavingCents > 0n) {
      opportunities.push({
        id: `opp-dup-${dup.id}`,
        title: `Cancel Duplicate ${dup.merchant} Billing Across ${dup.accountIds.length} Accounts`,
        type: 'Duplicate Subscription',
        description: `${dup.merchant} is being debited concurrently across ${dup.accountIds.length} bank cards in the same billing cycles.`,
        monthlySavingCents,
        annualSavingCents: monthlySavingCents * 12n,
        affectedAccountIds: dup.accountIds,
        recommendation: `Consolidate ${dup.merchant} onto a single virtual card and cancel the redundant subscription mandate.`,
      });
    }
  }

  // 5. International Forex Conversion Markups
  if (feeAudit.forexAndSwiftFeesCents > 8_000n) {
    const monthlySavingCents = divRoundCents(
      feeAudit.forexAndSwiftFeesCents * 3n,
      monthsBigInt * 4n,
    );
    const affected = Array.from(
      new Set(
        transactions
          .filter((t) => t.feeSubType === 'International / Forex Fee')
          .map((t) => t.accountId),
      ),
    );
    opportunities.push({
      id: 'opp-forex-fees',
      title: 'Reduce 2.75% Foreign Currency Card Conversion Commissions',
      type: 'Forex Optimization',
      description: `${formatZarFromCents(feeAudit.forexAndSwiftFeesCents)} spent on international POS currency conversion and SWIFT commissions.`,
      monthlySavingCents,
      annualSavingCents: monthlySavingCents * 12n,
      affectedAccountIds: affected,
      recommendation:
        'Route USD/EUR/GBP SaaS and travel spend through a zero-markup multi-currency wallet or Shyft/Foreign Currency Account.',
    });
  }

  // 6. Business Current Account Idle Cash Treasury Yield Sweep
  const lowYieldBizAccounts = accounts.filter(
    (a) =>
      a.ownership === 'business' &&
      a.accountType === 'Business Current' &&
      a.currentBalanceCents >= 8_000_000n &&
      (a.creditRatePct ?? 0) <= 2.5,
  );
  if (lowYieldBizAccounts.length > 0) {
    const idleFloatCents = lowYieldBizAccounts.reduce(
      (s, a) => s + maxCents(0n, a.currentBalanceCents - 3_500_000n),
      0n,
    );
    // 6.75% (675 bps) net rate uplift by sweeping surplus working capital to Commercial Money Market
    const annualUpliftCents = mulBpsCents(idleFloatCents, 675);
    const monthlySavingCents = divRoundCents(annualUpliftCents, 12n);
    if (monthlySavingCents >= 15_000n) {
      opportunities.push({
        id: 'opp-business-treasury-sweep',
        title: 'Sweep Idle Business Current Float to Commercial Money Market',
        type: 'Business Treasury Yield',
        description: `${formatZarFromCents(idleFloatCents, {decimals: 0})} in surplus business working capital sits in low-yield Business Current account(s) (${lowYieldBizAccounts.map((a) => `${a.bank} ${a.accountNumberMasked}`).join(', ')}).`,
        monthlySavingCents,
        annualSavingCents: annualUpliftCents,
        affectedAccountIds: lowYieldBizAccounts.map((a) => a.id),
        recommendation:
          'Automate a weekly treasury sweep above R 35,000 into a linked Commercial Money Market / Call account (~7.75%-8.10% p.a.).',
      });
    }
  }

  return opportunities.sort((a, b) =>
    b.annualSavingCents > a.annualSavingCents
      ? 1
      : b.annualSavingCents < a.annualSavingCents
        ? -1
        : 0,
  );
}

export function analyzePortfolio(
  allAccounts: BankAccount[],
  allTransactions: Transaction[],
  selectedScopeId: string | 'ALL' = 'ALL',
  ownershipFilter: OwnershipFilter = 'ALL',
): PortfolioAnalysis {
  // Always detect cross-account correlations across the entire portfolio first
  const {pairs: allPairs, annotatedTransactions} =
    detectCorrelatedTransfers(allTransactions);

  const activeAccounts = resolveScopedAccounts(
    allAccounts,
    selectedScopeId,
    ownershipFilter,
  );
  const activeAccountIds = new Set(activeAccounts.map((a) => a.id));
  const isUnfilteredPortfolio =
    selectedScopeId === 'ALL' && ownershipFilter === 'ALL';

  const filteredTransactions = (
    isUnfilteredPortfolio
      ? annotatedTransactions
      : annotatedTransactions.filter((t) => activeAccountIds.has(t.accountId))
  ).sort((a, b) => b.date.localeCompare(a.date));

  const correlatedTransfers = isUnfilteredPortfolio
    ? allPairs
    : allPairs.filter(
        (p) =>
          activeAccountIds.has(p.fromAccountId) ||
          activeAccountIds.has(p.toAccountId),
      );

  const subscriptions = analyzeSubscriptions(filteredTransactions);
  const allPortfolioSubs = analyzeSubscriptions(annotatedTransactions);
  const crossAccountDuplicates = allPortfolioSubs.filter(
    (s) => s.isDuplicateAcrossAccounts,
  );

  const feeAudit = computeFeeAudit(activeAccounts, filteredTransactions);
  const savingsOpportunities = generateSavingsOpportunities(
    activeAccounts,
    filteredTransactions,
    feeAudit,
    isUnfilteredPortfolio ? subscriptions : allPortfolioSubs,
  );

  // Category breakdown (excluding Income and Inter-Account Transfers)
  const uniqueMonthsCount = BigInt(
    Math.max(1, new Set(filteredTransactions.map((t) => t.date.slice(0, 7))).size),
  );

  const catTotals = new Map<MerchantCategory, {spendCents: bigint; count: number}>();
  let totalTrueSpendAndFeesCents = 0n;

  for (const tx of filteredTransactions) {
    if (
      tx.amountCents >= 0n ||
      tx.correlatedTransferId ||
      tx.category === 'Inter-Account Transfer' ||
      tx.category === 'Income & Dividends'
    ) {
      continue;
    }
    const abs = absCents(tx.amountCents);
    totalTrueSpendAndFeesCents += abs;
    const prev = catTotals.get(tx.category) ?? {spendCents: 0n, count: 0};
    catTotals.set(tx.category, {spendCents: prev.spendCents + abs, count: prev.count + 1});
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catTotals.entries())
    .map(([category, {spendCents, count}]) => {
      const monthlyAverageCents = divRoundCents(spendCents, uniqueMonthsCount);
      const reductionBps =
        category === 'Bank Fees' || category === 'Interest & Finance'
          ? 4500
          : category === 'Subscriptions & Media' || category === 'Dining & Lifestyle'
            ? 8500
            : 9500;

      const sharePct =
        totalTrueSpendAndFeesCents > 0n
          ? Number(divRoundCents(spendCents * 1000n, totalTrueSpendAndFeesCents)) / 10
          : 0;

      return {
        category,
        totalSpendCents: spendCents,
        txCount: count,
        sharePct,
        monthlyAverageCents,
        suggestedBudgetCents: roundCentsToStep(
          mulBpsCents(monthlyAverageCents, reductionBps),
          5_000n,
        ),
      };
    })
    .sort((a, b) =>
      b.totalSpendCents > a.totalSpendCents
        ? 1
        : b.totalSpendCents < a.totalSpendCents
          ? -1
          : 0,
    );

  // Monthly Cashflow Series
  const monthMap = new Map<
    string,
    {
      inflowCents: bigint;
      trueOutflowCents: bigint;
      bankFeesCents: bigint;
      interestPaidCents: bigint;
      internalTransfersCents: bigint;
    }
  >();

  for (const tx of filteredTransactions) {
    const month = tx.date.slice(0, 7);
    const entry = monthMap.get(month) ?? {
      inflowCents: 0n,
      trueOutflowCents: 0n,
      bankFeesCents: 0n,
      interestPaidCents: 0n,
      internalTransfersCents: 0n,
    };

    if (tx.correlatedTransferId || tx.category === 'Inter-Account Transfer') {
      if (tx.amountCents < 0n) entry.internalTransfersCents += absCents(tx.amountCents);
    } else if (tx.amountCents > 0n) {
      entry.inflowCents += tx.amountCents;
    } else {
      const abs = absCents(tx.amountCents);
      entry.trueOutflowCents += abs;
      if (tx.category === 'Bank Fees') entry.bankFeesCents += abs;
      if (tx.category === 'Interest & Finance') entry.interestPaidCents += abs;
    }
    monthMap.set(month, entry);
  }

  const monthlySeries: MonthlyCashflowPoint[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      label: formatMonthLabel(month),
      inflowCents: v.inflowCents,
      trueOutflowCents: v.trueOutflowCents,
      bankFeesCents: v.bankFeesCents,
      interestPaidCents: v.interestPaidCents,
      internalTransfersCents: v.internalTransfersCents,
      netSavingsCents: v.inflowCents - v.trueOutflowCents,
    }));

  const totalInflowCents = monthlySeries.reduce((s, m) => s + m.inflowCents, 0n);
  const trueExternalOutflowCents = monthlySeries.reduce((s, m) => s + m.trueOutflowCents, 0n);
  const grossInternalTransfersCents = monthlySeries.reduce(
    (s, m) => s + m.internalTransfersCents,
    0n,
  );
  const totalMonthlySubscriptionLoadCents = subscriptions.reduce(
    (s, sub) => s + sub.monthlyAverageCents,
    0n,
  );
  const annualizedSavingsPotentialCents = savingsOpportunities.reduce(
    (s, opp) => s + opp.annualSavingCents,
    0n,
  );
  const combinedBalanceCents = activeAccounts.reduce(
    (s, a) => s + a.currentBalanceCents,
    0n,
  );

  return {
    filteredTransactions,
    correlatedTransfers,
    crossAccountDuplicates,
    subscriptions,
    feeAudit,
    savingsOpportunities,
    categoryBreakdown,
    monthlySeries,
    totals: {
      totalInflowCents,
      trueExternalOutflowCents,
      grossInternalTransfersCents,
      netCashflowCents: totalInflowCents - trueExternalOutflowCents,
      totalMonthlySubscriptionLoadCents,
      annualizedSavingsPotentialCents,
      combinedBalanceCents,
    },
  };
}
