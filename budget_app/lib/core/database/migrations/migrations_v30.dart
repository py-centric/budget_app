import 'package:sqflite/sqflite.dart';
import '../database_tables_v30.dart';

/// SQLite v30 migration adding offline-first budget, wealth, payroll,
/// and invoice automation tables plus idempotent column extensions.
class MigrationsV30 {
  MigrationsV30._();

  static Future<void> migrate(Database db, int oldVersion) async {
    if (oldVersion < 30) {
      for (final ddl in DatabaseTablesV30.tables) {
        await db.execute(ddl);
      }

      await _addColumnIfMissing(
        db,
        'category_limits',
        'alert_threshold_pct',
        'REAL DEFAULT 80.0',
      );
      await _addColumnIfMissing(
        db,
        'budget_templates',
        'category',
        "TEXT DEFAULT 'personal'",
      );
      await _addColumnIfMissing(
        db,
        'budget_templates',
        'period_count',
        'INTEGER DEFAULT 1',
      );
      await _addColumnIfMissing(db, 'budget_templates', 'periods_json', 'TEXT');
      await _addColumnIfMissing(db, 'invoices', 'payment_terms', 'TEXT');
      await _addColumnIfMissing(db, 'invoices', 'po_number', 'TEXT');
      await _addColumnIfMissing(db, 'invoices', 'template_id', 'TEXT');
      await _addColumnIfMissing(db, 'invoices', 'customization_json', 'TEXT');
      await _addColumnIfMissing(
        db,
        'invoices',
        'recurring_schedule_id',
        'TEXT',
      );
      await _addColumnIfMissing(
        db,
        'invoices',
        'ledger_transaction_id',
        'TEXT',
      );
      await _addColumnIfMissing(
        db,
        'invoices',
        'last_reminder_sent_at',
        'TEXT',
      );
      await _addColumnIfMissing(
        db,
        'invoices',
        'reminder_count',
        'INTEGER DEFAULT 0',
      );
      await _addColumnIfMissing(db, 'expense_entries', 'vendor', 'TEXT');
      await _addColumnIfMissing(
        db,
        'expense_entries',
        'recurring_bill_id',
        'TEXT',
      );
      await _addColumnIfMissing(db, 'income_entries', 'vendor', 'TEXT');
      await _addColumnIfMissing(
        db,
        'income_entries',
        'recurring_bill_id',
        'TEXT',
      );

      for (final idx in v30Indices) {
        await db.execute(idx);
      }
    }
  }

  static const List<String> v30Indices = [
    'CREATE INDEX IF NOT EXISTS idx_milestones_budget ON budget_milestones (budget_id)',
    'CREATE INDEX IF NOT EXISTS idx_recurring_bills_due ON recurring_bills (next_due_date)',
    'CREATE INDEX IF NOT EXISTS idx_learning_pattern ON category_learning_rules (normalized_pattern)',
    'CREATE INDEX IF NOT EXISTS idx_depreciation_asset ON depreciation_records (asset_id, fiscal_year)',
    'CREATE INDEX IF NOT EXISTS idx_dividends_date ON dividend_payments (payment_date)',
    'CREATE INDEX IF NOT EXISTS idx_payslips_run ON payslips (payroll_run_id)',
    'CREATE INDEX IF NOT EXISTS idx_payslips_employee ON payslips (employee_id)',
    'CREATE INDEX IF NOT EXISTS idx_inv_sched_due ON recurring_invoice_schedules (next_issue_date)',
  ];

  static Future<void> _addColumnIfMissing(
    Database db,
    String table,
    String column,
    String definition,
  ) async {
    final info = await db.rawQuery('PRAGMA table_info($table)');
    if (info.isEmpty) return;
    final exists = info.any((row) => row['name'] == column);
    if (!exists) {
      await db.execute('ALTER TABLE $table ADD COLUMN $column $definition');
    }
  }
}
