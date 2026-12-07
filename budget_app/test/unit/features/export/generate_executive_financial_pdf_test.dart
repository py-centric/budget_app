import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/export/domain/usecases/generate_executive_financial_pdf.dart';

void main() {
  group('GenerateExecutiveFinancialPdf', () {
    const generator = GenerateExecutiveFinancialPdf();

    test('produces valid non-empty PDF bytes with %PDF header', () async {
      final bytes = await generator.call(
        ExecutiveReportData(
          reportTitle: 'Monthly Executive Financial Report',
          periodLabel: 'November 2026',
          currencyCode: 'ZAR',
          totalIncomeCents: 8500000,
          totalExpenseCents: 5200000,
          netWorthCents: 42000000,
          totalDebtCents: 6500000,
          categoryBreakdown: const [
            ExecutiveCategoryRow(
              categoryName: 'Housing',
              budgetCents: 2000000,
              actualCents: 1950000,
            ),
            ExecutiveCategoryRow(
              categoryName: 'Food',
              budgetCents: 800000,
              actualCents: 870000,
            ),
          ],
          savingsGoals: const [
            ExecutiveSavingsRow(
              name: 'Emergency Reserve',
              currentCents: 12000000,
              targetCents: 15000000,
            ),
          ],
          generatedAt: DateTime(2026, 11, 24),
        ),
      );

      expect(bytes.length, greaterThan(500));
      expect(String.fromCharCodes(bytes.take(4)), '%PDF');
    });
  });
}
