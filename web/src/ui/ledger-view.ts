import { CATEGORIES, type Category, type Transaction, type TransactionType } from '../domain/ledger.ts';
import { escapeHtml, formatZar } from './format.ts';

export interface LedgerFilterState {
  query: string;
  type: 'all' | TransactionType;
  category: 'all' | Category;
  account: string;
}

export function renderLedgerView(params: {
  transactions: readonly Transaction[];
  allTransactions: readonly Transaction[];
  filter: LedgerFilterState;
}): string {
  const { transactions, allTransactions, filter } = params;
  const accounts = Array.from(new Set(allTransactions.map((t) => t.account))).sort();
  let inflow = 0n;
  let outflow = 0n;
  for (const tx of transactions) {
    if (tx.type === 'income') inflow += tx.amountCents;
    else outflow += tx.amountCents;
  }

  return `
    <section class="card">
      <div class="card-head">
        <div>
          <h2>Transactions Ledger</h2>
          <p class="num">${transactions.length} matching entries | Inflow ${escapeHtml(formatZar(inflow))} | Outflow ${escapeHtml(formatZar(outflow))}</p>
        </div>
        <div class="card-actions">
          <button type="button" class="btn sm" data-open-import>Import CSV / OFX</button>
          <button type="button" class="btn sm" data-export-csv>Export CSV</button>
          <button type="button" class="btn sm" data-export-ofx>Export OFX</button>
          <button type="button" class="btn sm primary" data-add-tx>+ New Entry</button>
        </div>
      </div>

      <div class="filter-bar">
        <input
          type="search"
          class="input"
          id="ledger-search"
          value="${escapeHtml(filter.query)}"
          placeholder="Search description, category, or account (shortcut /)"
          aria-label="Search transactions"
        />
        <select class="select" id="ledger-type" aria-label="Filter by type">
          <option value="all" ${filter.type === 'all' ? 'selected' : ''}>All Types</option>
          <option value="income" ${filter.type === 'income' ? 'selected' : ''}>Income</option>
          <option value="expense" ${filter.type === 'expense' ? 'selected' : ''}>Expense</option>
        </select>
        <select class="select" id="ledger-category" aria-label="Filter by category">
          <option value="all" ${filter.category === 'all' ? 'selected' : ''}>All Categories</option>
          ${CATEGORIES.map(
            (c) => `<option value="${escapeHtml(c)}" ${filter.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`,
          ).join('')}
        </select>
        <select class="select" id="ledger-account" aria-label="Filter by account">
          <option value="all" ${filter.account === 'all' ? 'selected' : ''}>All Accounts</option>
          ${accounts
            .map(
              (acc) =>
                `<option value="${escapeHtml(acc)}" ${filter.account === acc ? 'selected' : ''}>${escapeHtml(acc)}</option>`,
            )
            .join('')}
        </select>
      </div>

      ${
        transactions.length === 0
          ? `<div class="empty-state">
              <h3>No matching transactions</h3>
              <p>Adjust your search filters or record a new ZAR ledger entry.</p>
              <button type="button" class="btn primary" data-add-tx>Record Transaction</button>
            </div>`
          : `<div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Category</th>
                    <th>Account</th>
                    <th class="align-right">Amount (ZAR)</th>
                    <th class="align-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${transactions
                    .map(
                      (tx) => `
                      <tr>
                        <td class="num" style="white-space:nowrap;">${escapeHtml(tx.date)}</td>
                        <td>
                          <div style="font-weight:600;">${escapeHtml(tx.description)}</div>
                          <div class="field-hint" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                            <span>${tx.type === 'income' ? 'Credit' : 'Debit'}</span>
                            ${tx.autoTaxKind ? `<span class="badge warning">AUTO-TAX: ${escapeHtml(tx.autoTaxKind.replace('_', ' ').toUpperCase())}</span>` : ''}
                            ${tx.vatApplicable ? '<span class="badge brand">VAT</span>' : ''}
                            ${tx.inputVatCents && tx.inputVatCents > 0n ? `<span class="badge positive">INPUT VAT ${escapeHtml(formatZar(tx.inputVatCents))}</span>` : ''}
                            ${tx.isSalaryPayment ? '<span class="badge brand">PAYE</span>' : ''}
                          </div>
                        </td>
                        <td>
                          <select class="inline-select" data-inline-category="${escapeHtml(tx.id)}" aria-label="Category for ${escapeHtml(tx.description)}">
                            ${CATEGORIES.map(
                              (c) =>
                                `<option value="${escapeHtml(c)}" ${tx.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`,
                            ).join('')}
                          </select>
                        </td>
                        <td><span class="badge neutral">${escapeHtml(tx.account)}</span></td>
                        <td class="align-right num ${tx.type === 'income' ? 'amount-pos' : 'amount-neg'}">
                          ${tx.type === 'income' ? '+' : '-'}${escapeHtml(formatZar(tx.amountCents))}
                        </td>
                        <td class="align-right" style="white-space:nowrap;">
                          <button type="button" class="btn sm subtle" data-split-tx="${escapeHtml(tx.id)}">Split</button>
                          <button type="button" class="btn sm subtle" data-edit-tx="${escapeHtml(tx.id)}">Edit</button>
                          <button type="button" class="btn sm danger" data-delete-tx="${escapeHtml(tx.id)}">Delete</button>
                        </td>
                      </tr>
                    `,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </section>
  `;
}