import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:budget_app/core/constants/app_constants.dart';
import 'package:budget_app/core/database/database_migrations.dart';
import 'package:budget_app/core/database/database_schema.dart';
import 'package:budget_app/core/database/daos/milestone_dao.dart';
import 'package:budget_app/core/database/daos/recurring_bill_dao.dart';
import 'package:budget_app/core/database/daos/category_learning_dao.dart';
import 'package:budget_app/core/database/daos/physical_asset_dao.dart';
import 'package:budget_app/core/database/daos/dividend_dao.dart';
import 'package:budget_app/core/database/daos/payroll_dao.dart';
import 'package:budget_app/core/database/daos/inventory_dao.dart';
import 'package:budget_app/core/database/daos/invoice_automation_dao.dart';

void main() {
  setUpAll(() {
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfi;
  });

  group('SQLite v30 Migration and DAOs', () {
    late Database db;

    setUp(() async {
      db = await openDatabase(
        inMemoryDatabasePath,
        version: AppConstants.databaseVersion,
        onCreate: DatabaseSchema.onCreate,
      );
    });

    tearDown(() async {
      await db.close();
    });

    test('databaseVersion is bumped to 30', () {
      expect(AppConstants.databaseVersion, 30);
    });

    test(
      'creates all 15 v30 tables and allows idempotent re-run of onUpgrade',
      () async {
        await DatabaseMigrations.onUpgrade(db, 29, 30);
        final rows = await db.rawQuery(
          "SELECT name FROM sqlite_master WHERE type='table'",
        );
        final tableNames = rows.map((r) => r['name'] as String).toSet();

        const expected = [
          'budget_milestones',
          'recurring_bills',
          'category_learning_rules',
          'budget_alert_acknowledgements',
          'physical_assets',
          'depreciation_records',
          'dividend_payments',
          'dividend_schedules',
          'portfolio_targets',
          'employees',
          'payroll_runs',
          'payslips',
          'inventory_items',
          'recurring_invoice_schedules',
          'invoice_templates',
        ];
        for (final table in expected) {
          expect(tableNames, contains(table), reason: 'Missing table $table');
        }
      },
    );

    test(
      'all 8 new DAOs perform basic CRUD roundtrips with integer cents',
      () async {
        final milestoneDao = MilestoneDao(() async => db);
        await milestoneDao.saveMilestone({
          'id': 'ms_1',
          'budget_id': 'b_1',
          'title': 'Emergency Milestone',
          'target_date': '2026-12-31',
          'kind': 'savings_target',
          'target_amount_cents': 500000,
          'completed': 0,
        });
        expect((await milestoneDao.getAllMilestones()).length, 1);

        final billDao = RecurringBillDao(() async => db);
        await billDao.saveBill({
          'id': 'bill_1',
          'name': 'Fiber Internet',
          'vendor': 'ISP Corp',
          'kind': 'utility',
          'amount_cents': 89900,
          'currency': 'ZAR',
          'frequency': 'monthly',
          'billing_day': 1,
          'next_due_date': '2026-12-01',
          'account_id': 'acc_1',
          'category_id': 'utilities',
          'auto_log_to_ledger': 1,
          'active': 1,
          'logged_count': 0,
        });
        expect((await billDao.getAllBills()).length, 1);

        final learningDao = CategoryLearningDao(() async => db);
        await learningDao.saveRule({
          'id': 'lr_1',
          'pattern': 'woolworths',
          'vendor': 'Woolworths',
          'normalized_pattern': 'woolworths',
          'tokens_json': '["woolworths"]',
          'category_id': 'food',
          'type': 'expense',
          'weight': 2.0,
          'hit_count': 1,
          'last_used_at': '2026-11-24T00:00:00Z',
          'source': 'manual',
        });
        expect((await learningDao.getAllRules()).length, 1);

        final assetDao = PhysicalAssetDao(() async => db);
        await assetDao.saveAsset({
          'id': 'pa_1',
          'name': 'Delivery Van',
          'category': 'vehicle',
          'purchase_date': '2025-01-01',
          'purchase_cost_cents': 35000000,
          'salvage_value_cents': 5000000,
          'useful_life_years': 5,
          'depreciation_method': 'straight_line',
          'expense_category_id': 'transport',
          'account_id': 'acc_1',
        });
        expect((await assetDao.getAllAssets()).length, 1);

        final dividendDao = DividendDao(() async => db);
        await dividendDao.savePayment({
          'id': 'div_1',
          'symbol': 'VTI',
          'asset_name': 'Vanguard Total Stock',
          'amount_cents': 12500,
          'tax_withheld_cents': 1875,
          'net_amount_cents': 10625,
          'payment_date': '2026-09-30',
          'frequency': 'quarterly',
          'reinvested': 1,
          'account_id': 'acc_1',
        });
        expect((await dividendDao.getAllPayments()).length, 1);

        final payrollDao = PayrollDao(() async => db);
        await payrollDao.saveEmployee({
          'id': 'emp_1',
          'employee_code': 'EMP-001',
          'full_name': 'Thabo Mokoena',
          'role_title': 'Engineer',
          'department': 'Engineering',
          'email': 'thabo@example.com',
          'employment_type': 'full_time',
          'pay_basis': 'salaried',
          'base_rate_cents': 4500000,
          'standard_hours_per_month': 160,
          'tax_schedule': 'za_sars',
          'pension_contribution_pct': 7.5,
          'medical_deduction_cents': 250000,
          'default_allowance_cents': 0,
          'bank_name': 'FNB',
          'bank_account_last4': '4321',
          'payment_method': 'ACH / EFT',
          'start_date': '2025-01-01',
          'status': 'active',
        });
        expect((await payrollDao.getAllEmployees()).length, 1);

        final inventoryDao = InventoryDao(() async => db);
        await inventoryDao.saveItem({
          'id': 'inv_1',
          'sku': 'DEV-HR',
          'name': 'Software Consulting Hour',
          'description': 'Senior engineering consulting',
          'unit_price_cents': 150000,
          'unit': 'hour',
          'item_type': 'service',
          'default_tax_rate': 15.0,
          'currency': 'ZAR',
          'active': 1,
        });
        expect((await inventoryDao.getAllItems()).length, 1);

        final invAutoDao = InvoiceAutomationDao(() async => db);
        await invAutoDao.saveTemplate({
          'id': 'tpl_1',
          'name': 'Editorial Blue',
          'description': 'Clean editorial template',
          'default_tax_rate': 15.0,
          'default_due_days': 30,
          'default_notes': 'Thank you for your business',
          'customization_json': '{}',
        });
        expect((await invAutoDao.getAllTemplates()).length, 1);
      },
    );
  });
}
