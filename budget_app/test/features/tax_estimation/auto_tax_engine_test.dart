import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/budget/domain/entities/expense_entry.dart';
import 'package:budget_app/features/budget/domain/entities/income_entry.dart';
import 'package:budget_app/features/settings/domain/entities/user_settings.dart';
import 'package:budget_app/features/tax_estimation/domain/usecases/auto_tax_engine.dart';

void main() {
  group('AutoTaxEngine', () {
    test('calculates exact inclusive and exclusive VAT in integer cents', () {
      final excl = AutoTaxEngine.calculateVatCents(
        1000000,
        1500,
        inclusive: false,
      );
      expect(excl.netCents, 1000000);
      expect(excl.vatCents, 150000);
      expect(excl.grossCents, 1150000);

      final incl = AutoTaxEngine.calculateVatCents(
        1150000,
        1500,
        inclusive: true,
      );
      expect(incl.grossCents, 1150000);
      expect(incl.vatCents, 150000);
      expect(incl.netCents, 1000000);
    });

    test('builds linked VAT and provisional tax expenses for income', () {
      const settings = AutoTaxSettings(
        autoVatEnabled: true,
        vatRateBps: 1500,
        vatInclusive: true,
        incomeTaxReserveBps: 2700,
      );
      final income = IncomeEntry(
        id: 'inc-1',
        budgetId: 'b-1',
        amount: 11500.0,
        categoryId: 'cat-inc',
        description: 'Client Invoice',
        date: DateTime(2026, 12, 10),
      );

      final linked = AutoTaxEngine.buildLinkedIncomeTaxExpenses(
        income: income,
        settings: settings,
        isVatApplicable: true,
        taxCategoryId: 'cat-tax',
      );
      expect(linked.length, 2);
      expect(linked[0].id, 'inc-1::vat');
      expect(linked[0].amount, 1500.0);
      expect(linked[1].id, 'inc-1::prov_tax');
      expect(linked[1].amount, 2700.0);
    });

    test('computes SARS PAYE, UIF cap, SDL, and linked salary rows', () {
      const settings = AutoTaxSettings(
        businessPayeEnabled: true,
        includeEmployerSdl: true,
      );
      final salary = ExpenseEntry(
        id: 'sal-1',
        budgetId: 'b-1',
        amount: 35000.0,
        categoryId: 'cat-payroll',
        description: 'Engineer Salary',
        date: DateTime(2026, 12, 25),
      );

      final result = AutoTaxEngine.buildLinkedSalaryPayeExpenses(
        salaryExpense: salary,
        settings: settings,
        preTaxPensionCents: 0,
        taxCategoryId: 'cat-tax',
      );
      expect(result.paye.monthlyEmployeeSocialCents, 17712);
      expect(result.paye.monthlyEmployerLeviesCents, 17712 + 35000);
      expect(result.linkedExpenses.length, 2);
      expect(result.linkedExpenses[0].id, 'sal-1::paye');
      expect(result.linkedExpenses[1].id, 'sal-1::uif_sdl');
    });

    test('computes monthly SARS Net VAT payable and refund credits', () {
      const settings = AutoTaxSettings(
        autoVatEnabled: true,
        vatRateBps: 1500,
        vatInclusive: true,
      );
      final income = IncomeEntry(
        id: 'inc-s',
        budgetId: 'b-1',
        amount: 11500.0,
        categoryId: 'cat-inc',
        description: 'Retainer',
        date: DateTime(2026, 12, 5),
      );
      final linked = AutoTaxEngine.buildLinkedIncomeTaxExpenses(
        income: income,
        settings: settings,
        isVatApplicable: true,
        taxCategoryId: 'cat-tax',
      );
      final inputVatExp = ExpenseEntry(
        id: 'exp-1',
        budgetId: 'b-1',
        amount: 23000.0,
        categoryId: 'cat-hw',
        description: 'Laptop [Input VAT]',
        date: DateTime(2026, 12, 8),
      );
      final summary = AutoTaxEngine.computeMonthlySarsSummary(
        expenses: [...linked, inputVatExp],
        vatRateBps: 1500,
        vatInclusive: true,
      );
      expect(summary.outputVatCents, 150000);
      expect(summary.inputVatCents, 300000);
      expect(summary.netVatPayableCents, -150000);
      expect(summary.linkedCount, 1);
    });

    test('UserSettings round-trips AutoTaxSettings cleanly', () {
      const orig = UserSettings(
        currencyCode: 'ZAR',
        autoTax: AutoTaxSettings(
          autoVatEnabled: true,
          vatRateBps: 1500,
          vatInclusive: false,
          incomeTaxReserveBps: 2700,
          businessPayeEnabled: true,
        ),
      );
      final restored = UserSettings.fromMap(orig.toMap());
      expect(restored, orig);
      final legacy = UserSettings.fromMap(const {'currencyCode': 'ZAR'});
      expect(legacy.autoTax, const AutoTaxSettings());
    });
  });
}
