import {
  calculateMonthlyBondPayment,
  calculateUpfrontCosts,
  formatZAR,
  SA_PRIME_RATE,
} from '../domain/southAfricaMortgage.ts';
import { escapeHtml } from './format.ts';

/**
 * Compact SA Home Bond & Transfer Cost Estimator card salvaged from BondLedger
 * for Kintal's Utilities & Planning tab. Uses zero external dependencies.
 */
export function renderBondEstimatorCard(
  propertyPrice = 1_850_000,
  depositPct = 10,
  annualRatePct = SA_PRIME_RATE,
  termYears = 20,
): string {
  const safePrice = Math.max(250_000, Math.round(propertyPrice));
  const safeDepositPct = Math.min(80, Math.max(0, depositPct));
  const upfront = calculateUpfrontCosts(safePrice, safeDepositPct, false);
  const loanAmount = upfront.bondAmount;
  const monthlyRepayment = calculateMonthlyBondPayment(loanAmount, annualRatePct, termYears);
  const totalCashRequired = upfront.totalCashRequired;

  return `
    <section class="card" style="margin-top:16px;" data-testid="kintal-bond-estimator-card">
      <div class="card-head">
        <div>
          <h2>SA Home Bond &amp; Transfer Cost Estimator</h2>
          <p>Salvaged from BondLedger - SARB Prime ${SA_PRIME_RATE.toFixed(2)}% &amp; SARS 2025/2026 transfer duty brackets</p>
        </div>
        <span class="badge brand">Zero-PII Local Math</span>
      </div>
      <div class="kpi-grid" style="margin-bottom:8px;">
        <div class="kpi-card accent">
          <div class="kpi-label"><span>Purchase Price</span><span class="num">${safeDepositPct}% deposit</span></div>
          <div class="kpi-value num">${escapeHtml(formatZAR(safePrice))}</div>
          <div class="kpi-meta"><span>Loan principal</span><span class="num">${escapeHtml(formatZAR(loanAmount))}</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Est. Monthly Bond</span><span class="num">${termYears} yrs @ ${annualRatePct.toFixed(2)}%</span></div>
          <div class="kpi-value num">${escapeHtml(formatZAR(monthlyRepayment))}</div>
          <div class="kpi-meta"><span>Principal + interest</span><span class="num">Excl. R69 fee</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Upfront Legal &amp; Duty</span></div>
          <div class="kpi-value num">${escapeHtml(formatZAR(upfront.totalClosingCosts))}</div>
          <div class="kpi-meta"><span>Transfer duty</span><span class="num">${escapeHtml(formatZAR(upfront.transferDuty))}</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Total Cash to Settle</span></div>
          <div class="kpi-value num">${escapeHtml(formatZAR(totalCashRequired))}</div>
          <div class="kpi-meta"><span>Deposit + legal/duty</span><span class="num">ZAR estimate</span></div>
        </div>
      </div>
    </section>
  `;
}
