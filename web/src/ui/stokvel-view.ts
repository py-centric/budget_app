import {
  buildMemberContributionLedger,
  buildPayoutSchedule,
  summarizeStokvel,
  type StokvelConfig,
} from '../domain/stokvel.ts';
import { monthLabel } from '../domain/ledger.ts';
import { escapeHtml, formatZar } from './format.ts';

export function renderStokvelView(stokvel: StokvelConfig, selectedMonth: string): string {
  const summary = summarizeStokvel(stokvel, selectedMonth);
  const ledger = buildMemberContributionLedger(stokvel, selectedMonth);
  const schedule = buildPayoutSchedule(stokvel, selectedMonth, 6);
  const paidCount = ledger.filter((r) => r.status === 'paid').length;

  return `
    <div class="kpi-grid">
      <div class="kpi-card accent">
        <div class="kpi-label"><span>Available Pool</span><span class="badge brand">Rotating</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(summary.availableBalanceCents))}</div>
        <div class="kpi-meta"><span>${escapeHtml(stokvel.name)}</span><span class="num">${summary.totalMembers} members</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>${escapeHtml(monthLabel(selectedMonth))} Collected</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(summary.currentMonthCollectedCents))}</div>
        <div class="kpi-meta"><span>Target ${escapeHtml(formatZar(summary.currentMonthExpectedCents))}</span><span class="num">${paidCount}/${summary.totalMembers} paid</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Cumulative Inflows</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(summary.potCents))}</div>
        <div class="kpi-meta"><span>Disbursed</span><span class="num">${escapeHtml(formatZar(summary.disbursedCents))}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Next Payout Recipient</span></div>
        <div class="kpi-value" style="font-size:1.2rem;">${escapeHtml(summary.nextRecipient?.name ?? 'Unassigned')}</div>
        <div class="kpi-meta"><span>Monthly levy</span><span class="num">${escapeHtml(formatZar(stokvel.monthlyTargetCents))}</span></div>
      </div>
    </div>

    <div class="grid-main-aside">
      <section class="card">
        <div class="card-head">
          <div>
            <h2>Member Contribution Ledger</h2>
            <p>Integer ZAR cents tracking for ${escapeHtml(monthLabel(selectedMonth))}</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn sm" data-open-stokvel-member>Add Member</button>
            <button type="button" class="btn sm primary" data-record-stokvel-payout>Record Payout</button>
          </div>
        </div>
        ${
          ledger.length === 0
            ? '<div class="empty-state"><h3>No stokvel members</h3><p>Add members to configure your rotating savings circle.</p></div>'
            : `<div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Turn</th>
                      <th>Member</th>
                      <th>Status</th>
                      <th class="align-right">Paid</th>
                      <th class="align-right">Shortfall</th>
                      <th class="align-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${ledger
                      .map((row) => {
                        const badgeCls =
                          row.status === 'paid' ? 'positive' : row.status === 'partial' ? 'warning' : 'danger';
                        return `
                          <tr>
                            <td class="num">#${row.member.rotationOrder}</td>
                            <td>
                              <div style="font-weight:600;">${escapeHtml(row.member.name)}</div>
                              <div class="field-hint">${escapeHtml(row.member.phone || 'No phone')}</div>
                            </td>
                            <td><span class="badge ${badgeCls}">${escapeHtml(row.status.toUpperCase())}</span></td>
                            <td class="align-right num">${escapeHtml(formatZar(row.paidCents))}</td>
                            <td class="align-right num">${escapeHtml(formatZar(row.shortfallCents))}</td>
                            <td class="align-right">
                              <button type="button" class="btn sm" data-stokvel-mark-paid="${escapeHtml(row.member.id)}">Mark Paid</button>
                              <button type="button" class="btn sm subtle" data-stokvel-move-up="${escapeHtml(row.member.id)}" aria-label="Move up">Up</button>
                              <button type="button" class="btn sm danger" data-delete-stokvel-member="${escapeHtml(row.member.id)}">Delete</button>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>6-Month Payout Rotation</h2>
            <p>Deterministic turn schedule based on cycle order</p>
          </div>
        </div>
        <div class="goal-list">
          ${schedule
            .map(
              (slot) => `
              <div class="goal-item">
                <div class="bar-head">
                  <strong>${escapeHtml(slot.label)}</strong>
                  <span class="badge brand num">${escapeHtml(formatZar(slot.potCents))}</span>
                </div>
                <div class="kpi-meta">
                  <span>Recipient: ${escapeHtml(slot.recipient.name)}</span>
                  <span class="num">Turn #${slot.recipient.rotationOrder}</span>
                </div>
              </div>
            `,
            )
            .join('')}
        </div>
      </section>
    </div>
  `;
}
