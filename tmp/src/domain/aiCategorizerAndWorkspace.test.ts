import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../store/seedData';
import {
  buildFewShotExamplesForAi,
  createSeedCategoryLearningRules,
  recordManualCategorization,
  suggestCategoryFromHistory,
} from './expenseCategorizer';
import {
  applyCollaborativeEntryIdempotent,
  buildMissingLedgerTransactionsFromWorkspace,
  computeWorkspaceCycleTotals,
  extractKnownVendors,
  isWorkspaceTokenActive,
  removeCollaborativeEntryIdempotent,
} from './sharedWorkspace';
import { SharedWorkspaceHub } from '../../server/workspaceHub';

test('expenseCategorizer prioritizes vendor name & historical vendor spend stats', () => {
  const db = createSeedDatabase();
  const rules = createSeedCategoryLearningRules();
  const transactions = [
    ...db.transactions,
    {
      id: 'tx_hist_1',
      budgetId: db.activeBudgetId,
      accountId: db.accounts[0].id,
      categoryId: 'cat_groceries',
      type: 'expense' as const,
      status: 'actual' as const,
      vendor: 'Erewhon Market',
      description: 'Weekly produce run',
      amount: 112.5,
      date: '2026-11-10',
      tagIds: [],
    },
    {
      id: 'tx_hist_2',
      budgetId: db.activeBudgetId,
      accountId: db.accounts[0].id,
      categoryId: 'cat_groceries',
      type: 'expense' as const,
      status: 'actual' as const,
      vendor: 'Erewhon Market',
      description: 'Pantry restock',
      amount: 127.5,
      date: '2026-11-17',
      tagIds: [],
    },
  ];

  const suggestion = suggestCategoryFromHistory({
    vendor: 'Erewhon Market',
    description: 'Dinner ingredients',
    amount: 118,
    type: 'expense',
    categories: db.categories,
    transactions,
    learningRules: rules,
  });

  assert.ok(suggestion);
  assert.equal(suggestion.categoryId, 'cat_groceries');
  assert.equal(suggestion.source, 'vendor_history');
  assert.ok(suggestion.confidence >= 85);
  assert.ok(suggestion.vendorStats);
  assert.equal(suggestion.vendorStats.matchCount, 2);
  assert.equal(suggestion.vendorStats.averageAmount, 120);

  const examples = buildFewShotExamplesForAi({
    vendor: 'Erewhon Market',
    description: 'Dinner ingredients',
    type: 'expense',
    categories: db.categories,
    transactions,
    learningRules: rules,
    limit: 10,
  });
  assert.ok(examples.some((ex) => ex.vendor === 'Erewhon Market' && ex.categoryId === 'cat_groceries'));
});

test('expenseCategorizer learns vendor corrections and updates known vendors list', () => {
  const db = createSeedDatabase();
  let rules = createSeedCategoryLearningRules();
  rules = recordManualCategorization(rules, {
    vendor: 'Linear App',
    description: 'Team workspace subscription',
    categoryId: 'cat_software',
    type: 'expense',
    previousCategoryId: 'cat_office',
  });

  const suggestion = suggestCategoryFromHistory({
    vendor: 'Linear App',
    description: 'Monthly renewal',
    type: 'expense',
    categories: db.categories,
    transactions: db.transactions,
    learningRules: rules,
  });

  assert.ok(suggestion);
  assert.equal(suggestion.categoryId, 'cat_software');
  assert.ok(suggestion.confidence >= 86);

  const vendors = extractKnownVendors(db.transactions, rules);
  assert.ok(vendors.includes('Linear App'));
});

test('sharedWorkspace pure helpers enforce idempotency, cycle metrics, and owner ledger sync', () => {
  const db = createSeedDatabase();
  const entry = {
    id: 'collab_1',
    workspaceId: 'wsroom_test',
    budgetId: db.activeBudgetId,
    type: 'expense' as const,
    vendor: 'Blue Bottle Coffee',
    description: 'Client coffee meeting',
    amount: 24.5,
    date: '2026-11-23',
    categoryId: 'cat_groceries',
    categoryName: 'Groceries & Markets',
    accountId: db.accounts[0].id,
    loggedBy: 'Alex Rivera',
    loggedByRole: 'editor' as const,
    createdAt: '2026-11-23T12:00:00Z',
    source: 'collaborative' as const,
  };

  const first = applyCollaborativeEntryIdempotent([], entry);
  assert.equal(first.inserted, true);
  assert.equal(first.entries.length, 1);

  // Duplicate broadcast must be ignored idempotently
  const second = applyCollaborativeEntryIdempotent(first.entries, entry);
  assert.equal(second.inserted, false);
  assert.equal(second.entries.length, 1);

  const metrics = computeWorkspaceCycleTotals({
    plannedIncome: 10000,
    plannedExpense: 500,
    entries: second.entries,
  });
  assert.equal(metrics.actualExpense, 24.5);
  assert.equal(metrics.remainingExpenseBudget, 475.5);
  assert.equal(metrics.collaborativeCount, 1);
  assert.equal(metrics.byCollaborator[0].name, 'Alex Rivera');

  const missingForOwner = buildMissingLedgerTransactionsFromWorkspace({
    localTransactions: db.transactions,
    workspace: { id: 'wsroom_test', budgetId: db.activeBudgetId, entries: second.entries },
    fallbackAccountId: db.accounts[0].id,
  });
  assert.equal(missingForOwner.length, 1);
  assert.equal(missingForOwner[0].vendor, 'Blue Bottle Coffee');
  assert.equal(missingForOwner[0].loggedBy, 'Alex Rivera');

  // Reconciling again once synced produces zero duplicates
  const missingAgain = buildMissingLedgerTransactionsFromWorkspace({
    localTransactions: [...missingForOwner, ...db.transactions],
    workspace: { id: 'wsroom_test', budgetId: db.activeBudgetId, entries: second.entries },
    fallbackAccountId: db.accounts[0].id,
  });
  assert.equal(missingAgain.length, 0);

  const removed = removeCollaborativeEntryIdempotent(second.entries, 'collab_1');
  assert.equal(removed.removed, true);
  assert.equal(removed.entries.length, 0);

  // Expired & revoked token checks
  assert.equal(isWorkspaceTokenActive({ revoked: false, expiresAt: null }), true);
  assert.equal(isWorkspaceTokenActive({ revoked: true, expiresAt: null }), false);
  assert.equal(
    isWorkspaceTokenActive({ revoked: false, expiresAt: '2020-01-01T00:00:00Z' }, Date.now()),
    false
  );
});

test('SharedWorkspaceHub enforces token auth, RBAC viewer restrictions, room isolation, and instant revocation', () => {
  const db = createSeedDatabase();
  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId)!;
  const hub = new SharedWorkspaceHub();

  const createdA = hub.createWorkspace({
    title: 'Nov 2026 Shared',
    budgetId: activeBudget.id,
    budgetName: activeBudget.name,
    year: activeBudget.year,
    month: activeBudget.month,
    currency: activeBudget.currency,
    plannedIncome: activeBudget.plannedIncome,
    plannedExpense: activeBudget.plannedExpense,
    ownerName: 'Jordan',
    defaultInviteRole: 'editor',
    categories: db.categories,
    accounts: db.accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency })),
  });

  const createdB = hub.createWorkspace({
    title: 'Isolated Room B',
    budgetId: activeBudget.id,
    budgetName: activeBudget.name,
    year: activeBudget.year,
    month: activeBudget.month,
    currency: activeBudget.currency,
    plannedIncome: 5000,
    plannedExpense: 2000,
    ownerName: 'Sam',
    defaultInviteRole: 'editor',
    categories: db.categories,
    accounts: db.accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency })),
  });

  // Authenticate owner and editor
  const ownerAuthA = hub.authenticateToken(createdA.ownerToken);
  const editorAuthA = hub.authenticateToken(createdA.initialInviteToken);
  assert.equal(ownerAuthA?.role, 'owner');
  assert.equal(editorAuthA?.role, 'editor');
  assert.equal(editorAuthA?.workspaceId, createdA.workspace.id);

  // Room isolation: Room A token cannot access Room B
  const crossRoomAdd = hub.addEntry(createdB.workspace.id, editorAuthA!, 'Alex', {
    type: 'expense',
    vendor: 'Figma',
    description: 'Seat',
    amount: 45,
    date: '2026-11-23',
    categoryId: 'cat_software',
  });
  assert.equal(crossRoomAdd.ok, false);

  // Mint read-only viewer token & verify viewer cannot log expenses
  const viewerMint = hub.createInviteToken(createdA.workspace.id, ownerAuthA!, {
    label: 'Accountant View',
    role: 'viewer',
  });
  assert.ok(viewerMint);
  const viewerAuth = hub.authenticateToken(viewerMint.rawToken);
  assert.equal(viewerAuth?.role, 'viewer');

  const viewerAttempt = hub.addEntry(createdA.workspace.id, viewerAuth!, 'Auditor', {
    type: 'expense',
    vendor: 'Forbidden',
    description: 'Should fail',
    amount: 10,
    date: '2026-11-23',
    categoryId: 'cat_office',
  });
  assert.equal(viewerAttempt.ok, false);
  if (viewerAttempt.ok === false) {
    assert.equal(viewerAttempt.status, 403);
  }

  // Editor logs an expense with idempotency
  const logged = hub.addEntry(createdA.workspace.id, editorAuthA!, 'Alex Rivera', {
    id: 'collab_unique_1',
    type: 'expense',
    vendor: 'Figma',
    description: 'Design team seat',
    amount: 45,
    date: '2026-11-23',
    categoryId: 'cat_software',
  });
  assert.equal(logged.ok, true);
  if (logged.ok) {
    assert.equal(logged.inserted, true);
  }
  const loggedDup = hub.addEntry(createdA.workspace.id, editorAuthA!, 'Alex Rivera', {
    id: 'collab_unique_1',
    type: 'expense',
    vendor: 'Figma',
    description: 'Design team seat',
    amount: 45,
    date: '2026-11-23',
    categoryId: 'cat_software',
  });
  assert.equal(loggedDup.ok, true);
  if (loggedDup.ok) {
    assert.equal(loggedDup.inserted, false);
  }

  // Revoke editor token -> disconnects presence & rejects future auth and mutations
  hub.joinPresence(
    createdA.workspace.id,
    'client_alex',
    'Alex Rivera',
    'editor',
    editorAuthA!.tokenId
  );
  const revRes = hub.revokeInviteToken(
    createdA.workspace.id,
    ownerAuthA!,
    createdA.initialInviteSummary.id
  );
  assert.equal(revRes.revoked, true);
  assert.deepEqual(revRes.affectedClientIds, ['client_alex']);
  assert.equal(hub.authenticateToken(createdA.initialInviteToken), null);

  const postRevokeAttempt = hub.addEntry(createdA.workspace.id, editorAuthA!, 'Alex Rivera', {
    type: 'expense',
    vendor: 'Post Revoke',
    description: 'Blocked',
    amount: 20,
    date: '2026-11-23',
    categoryId: 'cat_office',
  });
  assert.equal(postRevokeAttempt.ok, false);
  if (postRevokeAttempt.ok === false) {
    assert.equal(postRevokeAttempt.status, 401);
  }
});
