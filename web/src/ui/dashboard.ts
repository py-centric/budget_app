import { monthLabel, shiftMonth, summarizeMonth, type BudgetLimit, type Transaction } from '../domain/ledger.ts';
import {
  computeMonthlyBurn,
  computeNetWorth,
  type WorkspaceExtension,
} from '../domain/enterprise.ts';
import { defaultAutoTaxSettings, summarizeSarsMonth } from '../domain/tax-engine.ts';
import type { VaultInsight } from '../ports/ai-port.ts';
import {
  clampPct,
  escapeHtml,
  formatPctBps,
  formatZar,
  renderCashflowSvgChart,
  type CashflowBarPoint,
} from './format.ts';

export function renderDashboardView(params: {
  transactions: readonly Transaction[];
  limits: readonly BudgetLimit[];
  workspace: WorkspaceExtension;
  selectedMonth: string;
  insights: readonly VaultInsight[];
}): string {
  const { transactions, limits, workspace, selectedMonth, insights } = params;
  const summary = summarizeMonth(transactions, selectedMonth, limits);
  const netWorth = computeNetWorth(workspace.profile, transactions);
  const burn = computeMonthlyBurn(transactions, selectedMonth, netWorth.cashCents);
  const runwayLabel = burn.runwayMonthsTenths >= 999 ? '99+ mo' : `${(burn.runwayMonthsTenths / 10).toFixed(1)} mo`;

  const chartPoints: CashflowBarPoint[] = [-2, -1, 0].map((offset) => {
    const m = shiftMonth(selectedMonth, offset);
    const ms = summarizeMonth(transactions, m, limits);
    return {
      label: monthLabel(m).split(' ')[0] ?? m,
      incomeCents: ms.incomeCents,
      expenseCents: ms.expenseCents,
      netCents: ms.netCents,
    };
  });

  const totalBudgetUsedBps =
    summary.totalLimitCents > 0n
      ? Number((summary.totalSpentCents * 10_000n) / summary.totalLimitCents)
      : 0;
  const taxSettings = workspace.taxSettings ?? defaultAutoTaxSettings(workspace.profile.kind);
  const sars = summarizeSarsMonth(transactions, selectedMonth, taxSettings);
  const showSarsCard =
    taxSettings.vatEnabled ||
    taxSettings.payeCalculatorEnabled ||
    taxSettings.incomeTaxReserveBps > 0 ||
    sars.linkedTaxCount > 0 ||
    sars.inputVatCents > 0n;

  return `
    <div class="kpi-grid">
      <div class="kpi-card accent">
        <div class="kpi-label">
          <span>Net Worth</span>
          <span class="badge brand">${escapeHtml(workspace.profile.kind.toUpperCase())}</span>
        </div>
        <div class="kpi-value num">${escapeHtml(formatZar(netWorth.netWorthCents))}</div>
        <div class="kpi-meta">
          <span>Liquid Cash</span>
          <span class="num">${escapeHtml(formatZar(netWorth.cashCents))}</span>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">
          <span>Monthly Burn</span>
          <span class="badge ${burn.runwayMonthsTenths < 30 ? 'danger' : 'positive'}">${runwayLabel} runway</span>
        </div>
        <div class="kpi-value num">${escapeHtml(formatZar(burn.burnCents))}</div>
        <div class="kpi-meta">
          <span>Avg daily burn</span>
          <span class="num">${escapeHtml(formatZar(burn.avgDailyBurnCents))}/day</span>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">
          <span>Net Cashflow</span>
          <span class="badge ${summary.netCents >= 0n ? 'positive' : 'danger'}">${formatPctBps(summary.savingsRateBasisPoints)} saved</span>
        </div>
        <div class="kpi-value num ${summary.netCents >= 0n ? 'amount-pos' : ''}">${escapeHtml(formatZar(summary.netCents, true))}</div>
        <div class="kpi-meta">
          <span>Inflow ${escapeHtml(formatZar(summary.incomeCents))}</span>
          <span class="num">Outflow ${escapeHtml(formatZar(summary.expenseCents))}</span>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">
          <span>Budget Utilisation</span>
          <span class="badge ${totalBudgetUsedBps > 10000 ? 'danger' : totalBudgetUsedBps > 8500 ? 'warning' : 'positive'}">${formatPctBps(totalBudgetUsedBps)}</span>
        </div>
        <div class="kpi-value num">${escapeHtml(formatZar(summary.totalSpentCents))}</div>
        <div class="kpi-meta">
          <span>Envelope cap</span>
          <span class="num">${escapeHtml(formatZar(summary.totalLimitCents))}</span>
        </div>
      </div>
    </div>

    <div class="grid-main-aside">
      <section class="card">
        <div class="card-head">
          <div>
            <h2>Executive Cashflow Trajectory</h2>
            <p>3-month inflow vs outflow comparison in integer ZAR cents</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn sm" data-nav-target="forecast">Open 6-Month Forecast</button>
          </div>
        </div>
        ${renderCashflowSvgChart(chartPoints)}
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Savings &amp; Capital Goals</h2>
            <p>Dedicated reserve sleeves for ${escapeHtml(workspace.profile.name)}</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn sm primary" data-open-goal>Add Goal</button>
          </div>
        </div>
        ${
          workspace.goals.length === 0
            ? '<div class="empty-state"><h3>No capital goals</h3><p>Create a reserve target to track liquidity progress.</p></div>'
            : `<div class="goal-list">
                ${workspace.goals
                  .map((goal) => {
                    const bps =
                      goal.targetCents > 0n
                        ? Number((goal.currentCents * 10_000n) / goal.targetCents)
                        : 0;
                    const pct = clampPct(bps);
                    return `
                      <div class="goal-item">
                        <div class="bar-head">
                          <strong>${escapeHtml(goal.name)}</strong>
                          <span class="num">${pct}%</span>
                        </div>
                        <div class="bar-track">
                          <div class="bar-fill ${pct >= 100 ? 'positive' : ''}" style="width:${pct}%"></div>
                        </div>
                        <div class="kpi-meta">
                          <span class="num">${escapeHtml(formatZar(goal.currentCents))} / ${escapeHtml(formatZar(goal.targetCents))}</span>
                          <button type="button" class="btn sm subtle" data-goal-topup="${escapeHtml(goal.id)}">+ R 1 000</button>
                          <button type="button" class="btn sm danger" data-delete-goal="${escapeHtml(goal.id)}">Delete</button>
                          <button type="button" class="btn sm subtle" data-edit-goal="${escapeHtml(goal.id)}">Edit</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </section>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card-head">
          <div>
            <h2>Budget vs Actual (${escapeHtml(monthLabel(selectedMonth))})</h2>
            <p>Category envelope discipline and remaining headroom</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn sm" data-open-limits>Edit Limits</button>
          </div>
        </div>
        ${
          summary.budgetRows.length === 0
            ? '<div class="empty-state"><h3>No budget limits set</h3><p>Configure monthly category limits to monitor spend variance.</p></div>'
            : `<div class="form-stack">
                ${summary.budgetRows
                  .map((row) => {
                    const pct = clampPct(row.usedBasisPoints);
                    const cls = row.over ? 'danger' : row.usedBasisPoints >= 8000 ? 'warning' : 'positive';
                    return `
                      <div class="bar-row">
                        <div class="bar-head">
                          <span><strong>${escapeHtml(row.category)}</strong> ${row.over ? '<span class="badge danger">Over</span>' : ''}</span>
                          <span class="num">${escapeHtml(formatZar(row.spentCents))} / ${escapeHtml(formatZar(row.limitCents))}</span>
                        </div>
                        <div class="bar-track">
                          <div class="bar-fill ${cls}" style="width:${pct}%"></div>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Deterministic Treasury Advisory</h2>
            <p>Offline rule-engine signals derived strictly from local ledger state</p>
          </div>
        </div>
        <div class="insight-list">
          ${insights
            .map(
              (ins) => `
              <div class="insight-item ${ins.tone === 'caution' ? 'warning' : ins.tone === 'celebrate' ? 'positive' : ''}">
                <div class="bar-head">
                  <strong>${escapeHtml(ins.title)}</strong>
                  <span class="badge ${ins.tone === 'caution' ? 'warning' : ins.tone === 'celebrate' ? 'positive' : 'neutral'}">${escapeHtml(ins.tone.toUpperCase())}</span>
                </div>
                <p style="font-size:0.82rem;color:var(--text-secondary);">${escapeHtml(ins.body)}</p>
              </div>
            `,
            )
            .join('')}
        </div>
      </section>
    </div>

    ${
      showSarsCard
        ? `<section class="card" style="margin-top:16px;">
            <div class="card-head">
              <div>
                <h2>SARS Net VAT Payable &amp; Payroll Tax (${escapeHtml(monthLabel(selectedMonth))})</h2>
                <p>Linked output VAT, claimable input VAT credits, provisional tax reserve, and PAYE/UIF/SDL</p>
              </div>
              <div class="card-actions">
                <button type="button" class="btn sm" data-nav-target="settings">Configure Tax Rules</button>
              </div>
            </div>
            <div class="kpi-grid">
              <div class="kpi-card">
                <div class="kpi-label"><span>Output VAT</span><span class="badge warning">LIABILITY</span></div>
                <div class="kpi-value num">${escapeHtml(formatZar(sars.outputVatCents))}</div>
                <div class="kpi-meta"><span>From VAT-applicable income</span></div>
              </div>
              <div class="kpi-card">
                <div class="kpi-label"><span>Input VAT Credits</span><span class="badge positive">CREDIT</span></div>
                <div class="kpi-value num">${escapeHtml(formatZar(sars.inputVatCents))}</div>
                <div class="kpi-meta"><span>From claimable expenses</span></div>
              </div>
              <div class="kpi-card accent">
                <div class="kpi-label">
                  <span>${sars.netVatPayableCents >= 0n ? 'Net VAT Payable' : 'Net VAT Refund'}</span>
                  <span class="badge ${sars.netVatPayableCents >= 0n ? 'warning' : 'positive'}">${sars.netVatPayableCents >= 0n ? 'DUE TO SARS' : 'REFUNDABLE'}</span>
                </div>
                <div class="kpi-value num">${escapeHtml(formatZar(sars.netVatPayableCents < 0n ? -sars.netVatPayableCents : sars.netVatPayableCents))}</div>
                <div class="kpi-meta"><span>Output minus Input VAT</span></div>
              </div>
              <div class="kpi-card">
                <div class="kpi-label"><span>PAYE, UIF/SDL &amp; Reserve</span><span class="badge brand">${sars.linkedTaxCount} LINKED</span></div>
                <div class="kpi-value num">${escapeHtml(formatZar(sars.payeWithheldCents + sars.uifSdlTotalCents + sars.provisionalTaxReserveCents))}</div>
                <div class="kpi-meta">
                  <span>PAYE ${escapeHtml(formatZar(sars.payeWithheldCents))}</span>
                  <span class="num">Prov ${escapeHtml(formatZar(sars.provisionalTaxReserveCents))}</span>
                </div>
              </div>
            </div>
          </section>`
        : ''
    }
  `;
}
