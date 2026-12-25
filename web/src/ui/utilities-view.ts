import {
  calculatePrepaidPurchase,
  formatKwhTenths,
  summarizeUtilitiesMonth,
  type UtilityTrackerConfig,
} from '../domain/utilities.ts';
import { monthLabel } from '../domain/ledger.ts';
import { clampPct, escapeHtml, formatZar } from './format.ts';
import { renderBondEstimatorCard } from './bond-estimator-card.ts';

export function renderUtilitiesView(utilities: UtilityTrackerConfig, selectedMonth: string): string {
  const summary = summarizeUtilitiesMonth(utilities, selectedMonth);
  const simPurchase = calculatePrepaidPurchase(50_000n, summary.totalKwhTenths, utilities.tariffBlocks);
  const reservePct =
    summary.recommendedReserveCents > 0n
      ? clampPct(Number((summary.fundedReserveCents * 10_000n) / summary.recommendedReserveCents))
      : 100;

  return `
    <div class="kpi-grid">
      <div class="kpi-card accent">
        <div class="kpi-label"><span>Prepaid Spend</span><span class="badge brand">Meter ${escapeHtml(utilities.meterNumber)}</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(summary.spentCents))}</div>
        <div class="kpi-meta"><span>Budget ${escapeHtml(formatZar(summary.budgetCents))}</span><span class="num">${formatKwhTenths(summary.totalKwhTenths)}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Load-Shedding Stage</span></div>
        <div class="kpi-value num">Stage ${utilities.loadSheddingStage}</div>
        <div class="kpi-meta"><span>Backup reserve target</span><span class="num">${escapeHtml(formatZar(summary.recommendedReserveCents))}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Funded Power Reserve</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(summary.fundedReserveCents))}</div>
        <div class="kpi-meta"><span>Coverage</span><span class="num">${reservePct}%</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Next R 500.00 Yield</span></div>
        <div class="kpi-value num">${formatKwhTenths(simPurchase.totalKwhTenths)}</div>
        <div class="kpi-meta"><span>IBT marginal rate</span><span class="num">${escapeHtml(formatZar(simPurchase.effectiveRateCentsPerKwh))}/kWh</span></div>
      </div>
    </div>

    <div class="grid-main-aside">
      <section class="card">
        <div class="card-head">
          <div>
            <h2>Prepaid Electricity Top-Ups</h2>
            <p>Inclining Block Tariff (IBT) audit log for ${escapeHtml(monthLabel(selectedMonth))}</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn sm primary" data-open-topup>Log Prepaid Top-Up</button>
          </div>
        </div>
        <div class="bar-row">
          <div class="bar-head">
            <span>Monthly Electricity Allocation (${escapeHtml(summary.currentBlockLabel)})</span>
            <span class="num">${escapeHtml(formatZar(summary.spentCents))} / ${escapeHtml(formatZar(summary.budgetCents))}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${summary.budgetUsedBasisPoints > 10000 ? 'danger' : summary.budgetUsedBasisPoints > 8000 ? 'warning' : 'positive'}" style="width:${clampPct(summary.budgetUsedBasisPoints)}%"></div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Meter</th>
                <th>Token (Last 4)</th>
                <th class="align-right">Units</th>
                <th class="align-right">Amount</th>
                <th class="align-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                utilities.topUps.length === 0
                  ? '<tr><td colspan="6" style="text-align:center;color:var(--muted);">No top-ups logged yet.</td></tr>'
                  : utilities.topUps
                      .map(
                        (top) => `
                        <tr>
                          <td class="num">${escapeHtml(top.date)}</td>
                          <td class="mono">${escapeHtml(top.meterLabel)}</td>
                          <td class="mono">****-${escapeHtml(top.tokenLast4 || '0000')}</td>
                          <td class="align-right num">${formatKwhTenths(top.kwhTenths)}</td>
                          <td class="align-right num">${escapeHtml(formatZar(top.amountCents))}</td>
                          <td class="align-right"><button type="button" class="btn sm danger" data-delete-topup="${escapeHtml(top.id)}">Delete</button></td>
                        </tr>
                      `,
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Load-Shedding Resilience</h2>
            <p>Adjust active Eskom stage to recalculate backup reserve</p>
          </div>
        </div>
        <div class="field">
          <label for="ls-stage-select">Current Load-Shedding Stage</label>
          <select id="ls-stage-select" class="select" data-ls-stage>
            ${[0, 1, 2, 3, 4, 5, 6, 7, 8]
              .map(
                (s) =>
                  `<option value="${s}" ${utilities.loadSheddingStage === s ? 'selected' : ''}>Stage ${s}</option>`,
              )
              .join('')}
          </select>
        </div>
        <div class="goal-item">
          <div class="bar-head">
            <span>Reserve Readiness</span>
            <span class="num">${reservePct}%</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${reservePct >= 100 ? 'positive' : 'warning'}" style="width:${reservePct}%"></div>
          </div>
          <div class="kpi-meta">
            <span>Reserve Gap</span>
            <span class="num">${escapeHtml(formatZar(summary.reserveGapCents))}</span>
          </div>
        </div>
      </section>
    </div>
    ${renderBondEstimatorCard()}
  `;
}
