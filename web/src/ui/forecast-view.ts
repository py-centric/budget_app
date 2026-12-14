import { summarizeMonth, type BudgetLimit, type Transaction } from '../domain/ledger.ts';
import {
  buildCashflowForecast,
  computeNetWorth,
  type WorkspaceExtension,
} from '../domain/enterprise.ts';
import {
  clampPct,
  escapeHtml,
  formatPctBps,
  formatZar,
  renderCashflowSvgChart,
  type CashflowBarPoint,
} from './format.ts';

export function renderForecastView(params: {
  transactions: readonly Transaction[];
  limits: readonly BudgetLimit[];
  workspace: WorkspaceExtension;
  selectedMonth: string;
  expenseDeltaBps: number;
}): string {
  const { transactions, limits, workspace, selectedMonth, expenseDeltaBps } = params;
  const netWorth = computeNetWorth(workspace.profile, transactions);
  const summary = summarizeMonth(transactions, selectedMonth, limits);
  const forecast = buildCashflowForecast(
    transactions,
    workspace.bills,
    selectedMonth,
    netWorth.cashCents,
    6,
    expenseDeltaBps,
  );

  const endingCash = forecast[forecast.length - 1]?.endingCashCents ?? netWorth.cashCents;
  const totalProjectedNet = forecast.reduce((acc, p) => acc + p.netCents, 0n);

  const chartPoints: CashflowBarPoint[] = forecast.map((p) => ({
    label: p.label.split(' ')[0] ?? p.month,
    incomeCents: p.projectedIncomeCents,
    expenseCents: p.projectedExpenseCents,
    netCents: p.netCents,
  }));

  return `
    <div class="kpi-grid">
      <div class="kpi-card accent">
        <div class="kpi-label"><span>Projected 6-Month Cash</span><span class="badge brand">Stress ${expenseDeltaBps >= 0 ? '+' : ''}${(expenseDeltaBps / 100).toFixed(0)}%</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(endingCash))}</div>
        <div class="kpi-meta"><span>Starting cash</span><span class="num">${escapeHtml(formatZar(netWorth.cashCents))}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>6-Month Net Accumulation</span></div>
        <div class="kpi-value num ${totalProjectedNet >= 0n ? 'amount-pos' : ''}">${escapeHtml(formatZar(totalProjectedNet, true))}</div>
        <div class="kpi-meta"><span>Cumulative surplus/deficit</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Gross Assets</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(netWorth.assetsCents))}</div>
        <div class="kpi-meta"><span>Liabilities</span><span class="num">${escapeHtml(formatZar(netWorth.liabilitiesCents))}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Active Savings Rate</span></div>
        <div class="kpi-value num">${formatPctBps(summary.savingsRateBasisPoints)}</div>
        <div class="kpi-meta"><span>Current period benchmark</span></div>
      </div>
    </div>

    <div class="grid-main-aside">
      <section class="card">
        <div class="card-head">
          <div>
            <h2>6-Month Cashflow Projection &amp; Stress Test</h2>
            <p>Adjust outflow inflation / spend shock to test treasury liquidity</p>
          </div>
          <div class="card-actions">
            <label for="forecast-stress" class="field-hint">Outflow Shock: <strong class="num">${expenseDeltaBps >= 0 ? '+' : ''}${(expenseDeltaBps / 100).toFixed(0)}%</strong></label>
            <input id="forecast-stress" type="range" min="-2000" max="3000" step="500" value="${expenseDeltaBps}" data-forecast-stress />
          </div>
        </div>
        ${renderCashflowSvgChart(chartPoints)}
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Month</th>
                <th class="align-right">Projected Inflow</th>
                <th class="align-right">Projected Outflow</th>
                <th class="align-right">Net Delta</th>
                <th class="align-right">Ending Cash</th>
              </tr>
            </thead>
            <tbody>
              ${forecast
                .map(
                  (p) => `
                  <tr>
                    <td>${escapeHtml(p.label)}</td>
                    <td class="align-right num">${escapeHtml(formatZar(p.projectedIncomeCents))}</td>
                    <td class="align-right num">${escapeHtml(formatZar(p.projectedExpenseCents))}</td>
                    <td class="align-right num ${p.netCents >= 0n ? 'amount-pos' : ''}">${escapeHtml(formatZar(p.netCents, true))}</td>
                    <td class="align-right num"><strong>${escapeHtml(formatZar(p.endingCashCents))}</strong></td>
                  </tr>
                `,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Spend Concentration</h2>
            <p>Current month expense share by category</p>
          </div>
        </div>
        ${
          summary.byCategory.length === 0
            ? '<div class="empty-state"><h3>No outflows recorded</h3><p>Add expense entries to analyze category concentration.</p></div>'
            : `<div class="form-stack">
                ${summary.byCategory
                  .map((row) => {
                    const bps =
                      summary.expenseCents > 0n
                        ? Number((row.spentCents * 10_000n) / summary.expenseCents)
                        : 0;
                    return `
                      <div class="bar-row">
                        <div class="bar-head">
                          <span><strong>${escapeHtml(row.category)}</strong></span>
                          <span class="num">${escapeHtml(formatZar(row.spentCents))} (${formatPctBps(bps)})</span>
                        </div>
                        <div class="bar-track">
                          <div class="bar-fill" style="width:${clampPct(bps)}%"></div>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </section>
    </div>
  `;
}
