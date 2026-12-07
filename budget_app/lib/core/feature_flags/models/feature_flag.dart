enum FeatureFlag {
  // Personal Features
  personalBudgets,
  emergencyFund,
  debtPayoff,
  personalLoans,
  savingsGoals,
  dividendTracking,
  portfolioRebalancer,

  // Business Features
  invoicingPayables,
  bankReconciliation,
  taxEstimation,
  billSplitting,
  payrollManagement,
  inventoryCatalog,
  invoicePipelineAndSchedules,
  accountingExports,

  // Universal Features
  multiBankAccounts,
  attachments,
  backupRestore,
  dataExport,
  financialCalculators,
  settingsAndTheme,
  cashFlowForecast,
  budgetAlerts,
  budgetMilestones,
  recurringBills,
  localAutoCategorizer,
  physicalAssets;

  String get key => name;
}
