export type VaultTone = 'steady' | 'caution' | 'celebrate';

export interface VaultInsight {
  readonly title: string;
  readonly body: string;
  readonly tone: VaultTone;
}

export interface BudgetVaultMetrics {
  readonly incomeCents: bigint;
  readonly expenseCents: bigint;
  readonly netCents: bigint;
  readonly savingsRateBasisPoints: number;
  readonly overBudgetCategories: readonly string[];
  readonly nearLimitCategories: readonly string[];
  readonly nextStokvelRecipient: string | null;
  readonly stokvelPotCents: bigint;
}

/**
 * Hexagonal budgeting assistant port. The bundled adapter is a deterministic
 * local rules engine; no budget data leaves the browser.
 */
export interface BudgetAiPort {
  advise(metrics: BudgetVaultMetrics): VaultInsight;
}

export class LocalVaultAdvisor implements BudgetAiPort {
  advise(metrics: BudgetVaultMetrics): VaultInsight {
    if (metrics.incomeCents === 0n && metrics.expenseCents === 0n) {
      return {
        title: 'Start with one honest month',
        body: 'Add income and a few real expenses. A useful budget begins with what actually happened, not what you hoped would happen.',
        tone: 'caution',
      };
    }
    if (metrics.overBudgetCategories.length > 0) {
      return {
        title: 'A category has crossed its line',
        body: `${metrics.overBudgetCategories.join(', ')} ${metrics.overBudgetCategories.length === 1 ? 'is' : 'are'} over the monthly limit. Move one planned expense rather than stealing from savings.`,
        tone: 'caution',
      };
    }
    if (metrics.nearLimitCategories.length > 0) {
      return {
        title: 'Close to the line, not over it',
        body: `${metrics.nearLimitCategories.join(', ')} ${metrics.nearLimitCategories.length === 1 ? 'is' : 'are'} above 85% of the limit with days still left in the month.`,
        tone: 'caution',
      };
    }
    if (metrics.savingsRateBasisPoints < 1_000) {
      return {
        title: 'Keep more of the month',
        body: `Net retention is ${(metrics.savingsRateBasisPoints / 100).toFixed(1)}%. Aim for 10% by naming the smallest recurring cost you can cancel this week.`,
        tone: 'steady',
      };
    }
    return {
      title: 'The vault is steady',
      body: `${(metrics.savingsRateBasisPoints / 100).toFixed(1)}% of income stayed with you this month. ${metrics.nextStokvelRecipient ? `The next stokvel payout rotates to ${metrics.nextStokvelRecipient}.` : 'Add stokvel members to model the next payout.'}`,
      tone: 'celebrate',
    };
  }
}
