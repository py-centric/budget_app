import { monthLabel } from '../domain/ledger.ts';
import type { RecurringBill } from '../domain/enterprise.ts';
import { escapeHtml, formatZar } from './format.ts';

export function renderCalendarView(bills: readonly RecurringBill[], selectedMonth: string): string {
  const [year, monthNum] = selectedMonth.split('-').map(Number);
  const firstDay = new Date(year!, (monthNum ?? 1) - 1, 1).getDay();
  const daysInMonth = new Date(year!, monthNum ?? 1, 0).getDate();

  let totalDueCents = 0n;
  let paidCents = 0n;
  let autopayCount = 0;
  for (const bill of bills) {
    totalDueCents += bill.amountCents;
    if (bill.lastPaidMonth === selectedMonth) paidCents += bill.amountCents;
    if (bill.autopay) autopayCount += 1;
  }
  const remainingCents = totalDueCents - paidCents;

  const cells: string[] = [];
  for (let i = 0; i < firstDay; i += 1) {
    cells.push('<div class="cal-day empty" aria-hidden="true"></div>');
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dayBills = bills.filter((b) => Math.min(b.dayOfMonth, daysInMonth) === d);
    cells.push(`
      <div class="cal-day ${dayBills.length > 0 ? 'has-bill' : ''}">
        <span class="cal-num num">${d}</span>
        ${dayBills
          .map((b) => {
            const isPaid = b.lastPaidMonth === selectedMonth;
            return `<span class="cal-chip ${isPaid ? 'paid' : ''}" title="${escapeHtml(b.name)} (${escapeHtml(formatZar(b.amountCents))})">${escapeHtml(b.name)}</span>`;
          })
          .join('')}
      </div>
    `);
  }

  return `
    <div class="kpi-grid">
      <div class="kpi-card accent">
        <div class="kpi-label"><span>Committed Bills</span><span class="badge brand">${bills.length} scheduled</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(totalDueCents))}</div>
        <div class="kpi-meta"><span>${escapeHtml(monthLabel(selectedMonth))}</span><span class="num">${autopayCount} autopay</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Settled This Month</span></div>
        <div class="kpi-value num amount-pos">${escapeHtml(formatZar(paidCents))}</div>
        <div class="kpi-meta"><span>Posted to ledger</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Remaining Obligations</span></div>
        <div class="kpi-value num">${escapeHtml(formatZar(remainingCents))}</div>
        <div class="kpi-meta"><span>Liquidity required</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Autopay Ratio</span></div>
        <div class="kpi-value num">${bills.length > 0 ? Math.round((autopayCount / bills.length) * 100) : 0}%</div>
        <div class="kpi-meta"><span>Direct debit coverage</span></div>
      </div>
    </div>

    <section class="card">
      <div class="card-head">
        <div>
          <h2>Recurring Bills &amp; Subscriptions Calendar</h2>
          <p>Monthly obligation schedule for ${escapeHtml(monthLabel(selectedMonth))}</p>
        </div>
        <div class="card-actions">
          <button type="button" class="btn sm primary" data-open-bill>+ Add Recurring Bill</button>
        </div>
      </div>
      <div class="calendar-grid">
        ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
          .map((day) => `<div class="cal-head">${day}</div>`)
          .join('')}
        ${cells.join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div>
          <h2>Scheduled Subscriptions &amp; Debit Orders</h2>
          <p>Mark a bill paid to automatically post an integer-cent ledger entry</p>
        </div>
      </div>
      ${
        bills.length === 0
          ? '<div class="empty-state"><h3>No recurring bills</h3><p>Add recurring leases, utilities, or subscriptions to forecast commitments.</p></div>'
          : `<div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Due Day</th>
                    <th>Obligation</th>
                    <th>Category</th>
                    <th>Frequency</th>
                    <th>Status</th>
                    <th class="align-right">Amount</th>
                    <th class="align-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${bills
                    .slice()
                    .sort((a, b) => a.dayOfMonth - b.dayOfMonth)
                    .map((bill) => {
                      const isPaid = bill.lastPaidMonth === selectedMonth;
                      return `
                        <tr>
                          <td class="num">Day ${bill.dayOfMonth}</td>
                          <td>
                            <div style="font-weight:600;">${escapeHtml(bill.name)}</div>
                            <div class="field-hint">${escapeHtml(bill.account)} ${bill.autopay ? '| Autopay' : '| Manual EFT'}</div>
                          </td>
                          <td><span class="badge neutral">${escapeHtml(bill.category)}</span></td>
                          <td>${escapeHtml(bill.frequency)}</td>
                          <td><span class="badge ${isPaid ? 'positive' : 'warning'}">${isPaid ? 'PAID' : 'DUE'}</span></td>
                          <td class="align-right num">${escapeHtml(formatZar(bill.amountCents))}</td>
                          <td class="align-right">
                            ${
                              isPaid
                                ? '<span class="field-hint">Settled</span>'
                                : `<button type="button" class="btn sm primary" data-pay-bill="${escapeHtml(bill.id)}">Mark Paid</button>`
                            }
                            <button type="button" class="btn sm subtle" data-edit-bill="${escapeHtml(bill.id)}">Edit</button>
                            <button type="button" class="btn sm danger" data-delete-bill="${escapeHtml(bill.id)}">Remove</button>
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
  `;
}
