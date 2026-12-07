/// SQLite v30 DDL definitions for AI Studio prototype offline-first modules.
/// All monetary columns use INTEGER minor units (*_cents) per [INV-ZAR-CENTS].
class DatabaseTablesV30 {
  DatabaseTablesV30._();

  static const List<String> tables = [
    budgetMilestones,
    recurringBills,
    categoryLearningRules,
    budgetAlertAcknowledgements,
    physicalAssets,
    depreciationRecords,
    dividendPayments,
    dividendSchedules,
    portfolioTargets,
    employees,
    payrollRuns,
    payslips,
    inventoryItems,
    recurringInvoiceSchedules,
    invoiceTemplates,
  ];

  static const String budgetMilestones = '''
    CREATE TABLE IF NOT EXISTS budget_milestones (
      id TEXT PRIMARY KEY,
      budget_id TEXT NOT NULL,
      title TEXT NOT NULL,
      target_date TEXT NOT NULL,
      kind TEXT NOT NULL,
      target_amount_cents INTEGER,
      linked_goal_id TEXT,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      notes TEXT
    )
  ''';

  static const String recurringBills = '''
    CREATE TABLE IF NOT EXISTS recurring_bills (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      vendor TEXT NOT NULL,
      kind TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      frequency TEXT NOT NULL,
      billing_day INTEGER NOT NULL,
      next_due_date TEXT NOT NULL,
      account_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      auto_log_to_ledger INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1,
      last_logged_date TEXT,
      last_logged_tx_id TEXT,
      logged_count INTEGER NOT NULL DEFAULT 0,
      notes TEXT
    )
  ''';

  static const String categoryLearningRules = '''
    CREATE TABLE IF NOT EXISTS category_learning_rules (
      id TEXT PRIMARY KEY,
      pattern TEXT NOT NULL,
      vendor TEXT,
      normalized_pattern TEXT NOT NULL,
      tokens_json TEXT NOT NULL,
      category_id TEXT NOT NULL,
      type TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 1.0,
      hit_count INTEGER NOT NULL DEFAULT 1,
      last_used_at TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual'
    )
  ''';

  static const String budgetAlertAcknowledgements = '''
    CREATE TABLE IF NOT EXISTS budget_alert_acknowledgements (
      alert_key TEXT PRIMARY KEY,
      acknowledged_at TEXT NOT NULL
    )
  ''';

  static const String physicalAssets = '''
    CREATE TABLE IF NOT EXISTS physical_assets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      serial_or_identifier TEXT,
      purchase_date TEXT NOT NULL,
      purchase_cost_cents INTEGER NOT NULL,
      salvage_value_cents INTEGER NOT NULL DEFAULT 0,
      useful_life_years INTEGER NOT NULL,
      depreciation_method TEXT NOT NULL DEFAULT 'straight_line',
      expense_category_id TEXT NOT NULL,
      account_id TEXT NOT NULL,
      notes TEXT
    )
  ''';

  static const String depreciationRecords = '''
    CREATE TABLE IF NOT EXISTS depreciation_records (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      fiscal_year INTEGER NOT NULL,
      amount_cents INTEGER NOT NULL,
      recorded_date TEXT NOT NULL,
      ledger_transaction_id TEXT,
      note TEXT,
      FOREIGN KEY (asset_id) REFERENCES physical_assets (id) ON DELETE CASCADE
    )
  ''';

  static const String dividendPayments = '''
    CREATE TABLE IF NOT EXISTS dividend_payments (
      id TEXT PRIMARY KEY,
      investment_id TEXT,
      symbol TEXT NOT NULL,
      asset_name TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      tax_withheld_cents INTEGER NOT NULL DEFAULT 0,
      net_amount_cents INTEGER NOT NULL,
      shares_held REAL,
      dividend_per_share_cents INTEGER,
      payment_date TEXT NOT NULL,
      frequency TEXT NOT NULL,
      reinvested INTEGER NOT NULL DEFAULT 0,
      account_id TEXT NOT NULL,
      ledger_transaction_id TEXT,
      schedule_id TEXT,
      notes TEXT
    )
  ''';

  static const String dividendSchedules = '''
    CREATE TABLE IF NOT EXISTS dividend_schedules (
      id TEXT PRIMARY KEY,
      investment_id TEXT,
      symbol TEXT NOT NULL,
      asset_name TEXT NOT NULL,
      frequency TEXT NOT NULL,
      amount_per_dist_cents INTEGER NOT NULL,
      dividend_per_share_cents INTEGER,
      shares REAL,
      next_payment_date TEXT NOT NULL,
      reinvested INTEGER NOT NULL DEFAULT 0,
      account_id TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      last_logged_date TEXT,
      notes TEXT
    )
  ''';

  static const String portfolioTargets = '''
    CREATE TABLE IF NOT EXISTS portfolio_targets (
      asset_class TEXT PRIMARY KEY,
      target_pct REAL NOT NULL
    )
  ''';

  static const String employees = '''
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      employee_code TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      department TEXT NOT NULL,
      email TEXT NOT NULL,
      employment_type TEXT NOT NULL,
      pay_basis TEXT NOT NULL,
      base_rate_cents INTEGER NOT NULL,
      standard_hours_per_month REAL NOT NULL DEFAULT 160,
      tax_schedule TEXT NOT NULL DEFAULT 'za_sars',
      tax_reference_number TEXT,
      pension_contribution_pct REAL NOT NULL DEFAULT 0,
      medical_deduction_cents INTEGER NOT NULL DEFAULT 0,
      default_allowance_cents INTEGER NOT NULL DEFAULT 0,
      bank_name TEXT NOT NULL DEFAULT '',
      bank_account_last4 TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT 'ACH / EFT',
      start_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    )
  ''';

  static const String payrollRuns = '''
    CREATE TABLE IF NOT EXISTS payroll_runs (
      id TEXT PRIMARY KEY,
      run_number TEXT NOT NULL,
      period_month TEXT NOT NULL,
      period_label TEXT NOT NULL,
      pay_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      currency TEXT NOT NULL DEFAULT 'ZAR',
      disbursement_account_id TEXT NOT NULL,
      expense_category_id TEXT NOT NULL,
      total_gross_cents INTEGER NOT NULL,
      total_tax_deductions_cents INTEGER NOT NULL,
      total_employer_levies_cents INTEGER NOT NULL,
      total_net_pay_cents INTEGER NOT NULL,
      total_employer_cost_cents INTEGER NOT NULL,
      ledger_transaction_id TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      paid_at TEXT
    )
  ''';

  static const String payslips = '''
    CREATE TABLE IF NOT EXISTS payslips (
      id TEXT PRIMARY KEY,
      payslip_number TEXT NOT NULL,
      payroll_run_id TEXT NOT NULL,
      employee_id TEXT NOT NULL,
      employee_snapshot_json TEXT NOT NULL,
      period_month TEXT NOT NULL,
      pay_date TEXT NOT NULL,
      currency TEXT NOT NULL,
      hours_worked REAL NOT NULL,
      overtime_hours REAL NOT NULL DEFAULT 0,
      overtime_multiplier REAL NOT NULL DEFAULT 1.5,
      base_pay_cents INTEGER NOT NULL,
      overtime_pay_cents INTEGER NOT NULL DEFAULT 0,
      bonus_pay_cents INTEGER NOT NULL DEFAULT 0,
      allowances_cents INTEGER NOT NULL DEFAULT 0,
      reimbursements_cents INTEGER NOT NULL DEFAULT 0,
      gross_taxable_pay_cents INTEGER NOT NULL,
      total_gross_cents INTEGER NOT NULL,
      pension_deduction_cents INTEGER NOT NULL DEFAULT 0,
      income_tax_paye_cents INTEGER NOT NULL DEFAULT 0,
      employee_social_levy_cents INTEGER NOT NULL DEFAULT 0,
      medical_deduction_cents INTEGER NOT NULL DEFAULT 0,
      other_deductions_cents INTEGER NOT NULL DEFAULT 0,
      total_deductions_cents INTEGER NOT NULL DEFAULT 0,
      employer_social_levies_cents INTEGER NOT NULL DEFAULT 0,
      net_pay_cents INTEGER NOT NULL,
      total_employer_cost_cents INTEGER NOT NULL,
      effective_tax_rate_pct REAL NOT NULL DEFAULT 0,
      ytd_gross_cents INTEGER NOT NULL DEFAULT 0,
      ytd_tax_cents INTEGER NOT NULL DEFAULT 0,
      ytd_net_cents INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      FOREIGN KEY (payroll_run_id) REFERENCES payroll_runs (id) ON DELETE CASCADE
    )
  ''';

  static const String inventoryItems = '''
    CREATE TABLE IF NOT EXISTS inventory_items (
      id TEXT PRIMARY KEY,
      sku TEXT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      unit_price_cents INTEGER NOT NULL,
      unit TEXT NOT NULL DEFAULT 'unit',
      category TEXT,
      item_type TEXT NOT NULL DEFAULT 'service',
      default_tax_rate REAL,
      currency TEXT DEFAULT 'USD',
      active INTEGER NOT NULL DEFAULT 1
    )
  ''';

  static const String recurringInvoiceSchedules = '''
    CREATE TABLE IF NOT EXISTS recurring_invoice_schedules (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      client_id TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      tax_rate REAL NOT NULL DEFAULT 0,
      tax_mode TEXT NOT NULL DEFAULT 'exclusive',
      items_json TEXT NOT NULL,
      notes TEXT,
      interval_count INTEGER NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'month',
      next_issue_date TEXT NOT NULL,
      due_days_offset INTEGER NOT NULL DEFAULT 30,
      end_date TEXT,
      auto_log_to_ledger INTEGER NOT NULL DEFAULT 0,
      ledger_account_id TEXT NOT NULL DEFAULT '',
      ledger_category_id TEXT NOT NULL DEFAULT '',
      ledger_tx_status TEXT NOT NULL DEFAULT 'actual',
      invoice_status TEXT NOT NULL DEFAULT 'draft',
      template_id TEXT,
      customization_json TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      last_generated_date TEXT,
      generated_count INTEGER NOT NULL DEFAULT 0
    )
  ''';

  static const String invoiceTemplates = '''
    CREATE TABLE IF NOT EXISTS invoice_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      default_tax_rate REAL NOT NULL DEFAULT 0,
      default_due_days INTEGER NOT NULL DEFAULT 30,
      default_notes TEXT NOT NULL DEFAULT '',
      default_items_json TEXT,
      customization_json TEXT NOT NULL
    )
  ''';
}
