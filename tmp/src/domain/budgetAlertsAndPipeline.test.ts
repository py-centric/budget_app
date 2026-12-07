import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBudgetPushNotificationPayload,
  evaluateBudgetAlerts,
} from './budgetAlerts';
import {
  applyKanbanStageTransition,
  buildInvoicePipeline,
  formatInvoiceReminderStatus,
  resolveInvoicePipelineStage,
} from './invoicePipeline';
import { createSeedDatabase } from '../store/seedData';
import { calculateBudgetSummary } from './financeEngine';

test('evaluateBudgetAlerts detects threshold warnings, over-budget breaches, custom category thresholds, and deduplicates push payloads', () => {
  const db = createSeedDatabase();
  const novTxs = db.transactions.filter((t) => t.budgetId === 'budget_2026_11');
  const summary = calculateBudgetSummary(novTxs, '2026-11-20');

  const initialReport = evaluateBudgetAlerts({
    budgetId: 'budget_2026_11',
    budgetName: 'November 2026',
    categories: db.categories,
    categoryLimits: db.categoryLimits,
    categoryTotals: summary.categoryTotals,
    preferences: db.activeBudgetId ? { enabled: true, defaultThresholdPct: 80, pushNotificationsEnabled: true, acknowledgedAlertKeys: [] } : undefined,
    sourceCurrency: 'USD',
    displayCurrency: 'USD',
  });

  // Housing ($2,350 / $2,400 = 97.9% >= 85%), Software ($412.50 / $450 = 91.7% >= 80%), Groceries ($786.25 / $950 = 82.8% >= 80%)
  assert.equal(initialReport.triggeredAlerts.length, 3);
  assert.equal(initialReport.thresholdWarningCount, 3);
  assert.equal(initialReport.overBudgetCount, 0);

  const housingAlert = initialReport.triggeredAlerts.find((a) => a.categoryId === 'cat_housing')!;
  assert.equal(housingAlert.thresholdPct, 85);
  assert.equal(housingAlert.utilizationPct, 97.9);
  assert.equal(housingAlert.severity, 'threshold_warning');

  const payload = buildBudgetPushNotificationPayload(housingAlert);
  assert.ok(payload.title.includes('Housing & Rent'));
  assert.equal(payload.severity, 'threshold_warning');

  // Simulate adding $100 expense to Software ($512.50 / $450 = 113.9%) -> escalates to over_budget
  const escalatedTotals = {
    ...summary.categoryTotals,
    cat_software: 512.5,
  };
  const previouslyDispatched = new Set(initialReport.triggeredAlerts.map((a) => a.alertKey));
  const escalatedReport = evaluateBudgetAlerts({
    budgetId: 'budget_2026_11',
    budgetName: 'November 2026',
    categories: db.categories,
    categoryLimits: db.categoryLimits,
    categoryTotals: escalatedTotals,
    preferences: {
      enabled: true,
      defaultThresholdPct: 80,
      pushNotificationsEnabled: true,
      acknowledgedAlertKeys: [housingAlert.alertKey],
    },
    previouslyDispatchedKeys: previouslyDispatched,
  });

  assert.equal(escalatedReport.overBudgetCount, 1);
  // Housing was acknowledged so visibleAlerts excludes it
  assert.equal(escalatedReport.visibleAlerts.length, 2);
  // Software escalated from threshold_warning to over_budget so its alertKey is new -> appears in unpushedAlerts!
  assert.equal(escalatedReport.unpushedAlerts.length, 1);
  assert.equal(escalatedReport.unpushedAlerts[0].categoryId, 'cat_software');
  assert.equal(escalatedReport.unpushedAlerts[0].severity, 'over_budget');
});

test('buildInvoicePipeline classifies Sent, Viewed, Overdue, Paid, and Draft stages and handles Kanban stage transitions', () => {
  const db = createSeedDatabase();
  const pipeline = buildInvoicePipeline({
    invoices: db.invoices,
    clients: db.clients,
    referenceDate: '2026-11-23',
    targetCurrency: 'USD',
  });

  // Seed database has populated invoices across all 4 core stages + 1 draft
  assert.equal(pipeline.coreColumns.length, 4);
  assert.ok(pipeline.columns.sent.invoiceCount >= 2);
  assert.ok(pipeline.columns.viewed.invoiceCount >= 1);
  assert.ok(pipeline.columns.overdue.invoiceCount >= 1);
  assert.ok(pipeline.columns.paid.invoiceCount >= 1);
  assert.ok(pipeline.columns.draft.invoiceCount >= 1);

  const overdueCard = pipeline.columns.overdue.cards[0];
  assert.equal(overdueCard.canResendReminder, true);
  assert.ok(overdueCard.daysOverdue > 0);
  const reminderBadge = formatInvoiceReminderStatus(overdueCard.invoice, '2026-11-23');
  assert.equal(reminderBadge, 'Reminded 5d ago · 1x');

  // Kanban move: Sent -> Viewed stamps viewedAt
  const sentInv = pipeline.columns.sent.cards.find((c) => c.invoice.status === 'sent')!.invoice;
  const movedToViewed = applyKanbanStageTransition(sentInv, 'viewed', '2026-11-23');
  assert.equal(movedToViewed.status, 'viewed');
  assert.equal(movedToViewed.viewedAt, '2026-11-23');
  assert.equal(resolveInvoicePipelineStage(movedToViewed, '2026-11-23'), 'viewed');

  // Kanban move: Overdue -> Viewed extends past-due dueDate so card stays in Viewed
  const movedFromOverdue = applyKanbanStageTransition(overdueCard.invoice, 'viewed', '2026-11-23');
  assert.equal(movedFromOverdue.status, 'viewed');
  assert.equal(movedFromOverdue.dueDate, '2026-11-30');
  assert.equal(resolveInvoicePipelineStage(movedFromOverdue, '2026-11-23'), 'viewed');

  // Kanban move: Viewed -> Paid settles balanceDue; moving back to Sent restores unpaid balance
  const movedToPaid = applyKanbanStageTransition(movedToViewed, 'paid', '2026-11-23', () => 'ip_test');
  assert.equal(movedToPaid.status, 'paid');
  assert.equal(resolveInvoicePipelineStage(movedToPaid, '2026-11-23'), 'paid');

  const reopenedToSent = applyKanbanStageTransition(movedToPaid, 'sent', '2026-11-23');
  assert.equal(reopenedToSent.status, 'sent');
  assert.equal(reopenedToSent.payments.length, 0);
  assert.equal(resolveInvoicePipelineStage(reopenedToSent, '2026-11-23'), 'sent');
});
