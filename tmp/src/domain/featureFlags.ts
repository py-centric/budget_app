import type { FeatureFlag, ReleaseEdition } from './types';

export interface FeatureFlagDescriptor {
  flag: FeatureFlag;
  label: string;
  domain: 'Core' | 'Personal' | 'Business' | 'Shared';
  description: string;
}

export const ALL_FEATURE_FLAGS: FeatureFlagDescriptor[] = [
  {
    flag: 'personalBudgets',
    label: 'Personal Monthly Budgets',
    domain: 'Personal',
    description: 'Household budget templates, personal spend tracking, and category allowances.',
  },
  {
    flag: 'disposableBudgets',
    label: 'Disposable & Project Budgets',
    domain: 'Shared',
    description: 'Standalone event, travel, or project budgets with lifecycle archives.',
  },
  {
    flag: 'multiAccounts',
    label: 'Multi-Bank Accounts & Transfers',
    domain: 'Shared',
    description: 'Independent bank accounts, transfers, and account-scoped ledger summaries.',
  },
  {
    flag: 'creditCards',
    label: 'Credit Cards',
    domain: 'Shared',
    description: 'Credit limits, balances, utilization ratios, and statement tracking.',
  },
  {
    flag: 'personalLoans',
    label: 'Personal Loans',
    domain: 'Personal',
    description: 'Personal loan balances, APR schedules, and repayment logs.',
  },
  {
    flag: 'savingsGoals',
    label: 'Savings Goals',
    domain: 'Personal',
    description: 'Target-based personal savings goals and contribution logs.',
  },
  {
    flag: 'investments',
    label: 'Investment Portfolio',
    domain: 'Shared',
    description: 'Portfolio holdings, cost basis, market valuation, and ROI tracking.',
  },
  {
    flag: 'netWorthHistory',
    label: 'Net Worth History',
    domain: 'Shared',
    description: 'Historical asset vs. liability snapshots and multi-month trends.',
  },
  {
    flag: 'emergencyFund',
    label: 'Emergency Fund Calculator',
    domain: 'Personal',
    description: 'Months-of-runway emergency reserve modeling and readiness checks.',
  },
  {
    flag: 'debtPayoff',
    label: 'Debt Payoff Planner',
    domain: 'Personal',
    description: 'Snowball vs. Avalanche comparative payoff simulator.',
  },
  {
    flag: 'invoicingPayables',
    label: 'Invoicing, Clients & Payables',
    domain: 'Business',
    description: 'Client directory, outgoing PDF invoices, vendor payables, and VAT/GST tools.',
  },
  {
    flag: 'bankReconciliation',
    label: 'Bank Reconciliation',
    domain: 'Business',
    description: 'Statement balance verification and cleared ledger entry matching.',
  },
  {
    flag: 'taxEstimation',
    label: 'Tax Estimation',
    domain: 'Business',
    description: 'Progressive income tax bracket liability and effective rate estimator.',
  },
  {
    flag: 'billSplitting',
    label: 'Bill Splitting',
    domain: 'Business',
    description: 'Equal, custom amount, and percentage-based shared expense splitting.',
  },
  {
    flag: 'gamification',
    label: 'Milestones & Streaks',
    domain: 'Shared',
    description: 'Budget consistency streaks and financial milestone achievements.',
  },
];

const PERSONAL_ONLY_FLAGS: ReadonlySet<FeatureFlag> = new Set([
  'personalBudgets',
  'emergencyFund',
  'debtPayoff',
  'personalLoans',
  'savingsGoals',
]);

const BUSINESS_ONLY_FLAGS: ReadonlySet<FeatureFlag> = new Set([
  'invoicingPayables',
  'bankReconciliation',
  'taxEstimation',
  'billSplitting',
]);

export class FeatureGateService {
  static isEnabled(edition: ReleaseEdition, flag: FeatureFlag): boolean {
    if (edition === 'combined') {
      return true;
    }
    if (edition === 'personal') {
      return !BUSINESS_ONLY_FLAGS.has(flag);
    }
    // business edition
    return !PERSONAL_ONLY_FLAGS.has(flag);
  }

  static getActiveFlags(edition: ReleaseEdition): FeatureFlag[] {
    return ALL_FEATURE_FLAGS.filter((d) => this.isEnabled(edition, d.flag)).map((d) => d.flag);
  }

  static getEditionSummary(edition: ReleaseEdition): {
    label: string;
    subtitle: string;
    enabledCount: number;
    totalCount: number;
  } {
    const enabledCount = this.getActiveFlags(edition).length;
    const totalCount = ALL_FEATURE_FLAGS.length;
    if (edition === 'personal') {
      return {
        label: 'Personal Edition',
        subtitle: 'Household budgets, personal loans, savings goals, debt payoff, and emergency readiness.',
        enabledCount,
        totalCount,
      };
    }
    if (edition === 'business') {
      return {
        label: 'Business Edition',
        subtitle: 'Commercial ledger, client invoicing, vendor payables, bank reconciliation, and tax estimation.',
        enabledCount,
        totalCount,
      };
    }
    return {
      label: 'Combined Edition',
      subtitle: 'All personal wealth and commercial business workflows unified in a single offline workspace.',
      enabledCount,
      totalCount,
    };
  }
}
