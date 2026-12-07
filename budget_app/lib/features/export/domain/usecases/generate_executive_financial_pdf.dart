import 'dart:typed_data';
import 'package:equatable/equatable.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:budget_app/core/utils/money_units.dart';

class ExecutiveCategoryRow extends Equatable {
  final String categoryName;
  final int budgetCents;
  final int actualCents;

  const ExecutiveCategoryRow({
    required this.categoryName,
    required this.budgetCents,
    required this.actualCents,
  });

  int get varianceCents => budgetCents - actualCents;

  @override
  List<Object?> get props => [categoryName, budgetCents, actualCents];
}

class ExecutiveSavingsRow extends Equatable {
  final String name;
  final int currentCents;
  final int targetCents;

  const ExecutiveSavingsRow({
    required this.name,
    required this.currentCents,
    required this.targetCents,
  });

  double get progressPct => targetCents > 0
      ? ((currentCents / targetCents) * 100.0).clamp(0, 100)
      : 0;

  @override
  List<Object?> get props => [name, currentCents, targetCents];
}

class ExecutiveReportData extends Equatable {
  final String reportTitle;
  final String periodLabel;
  final String currencyCode;
  final int totalIncomeCents;
  final int totalExpenseCents;
  final int netWorthCents;
  final int totalDebtCents;
  final List<ExecutiveCategoryRow> categoryBreakdown;
  final List<ExecutiveSavingsRow> savingsGoals;
  final DateTime generatedAt;

  const ExecutiveReportData({
    required this.reportTitle,
    required this.periodLabel,
    required this.currencyCode,
    required this.totalIncomeCents,
    required this.totalExpenseCents,
    required this.netWorthCents,
    required this.totalDebtCents,
    required this.categoryBreakdown,
    required this.savingsGoals,
    required this.generatedAt,
  });

  int get netCashFlowCents => totalIncomeCents - totalExpenseCents;

  @override
  List<Object?> get props => [
    reportTitle,
    periodLabel,
    currencyCode,
    totalIncomeCents,
    totalExpenseCents,
    netWorthCents,
    totalDebtCents,
    categoryBreakdown,
    savingsGoals,
    generatedAt,
  ];
}

/// Generates a multi-section A4 executive financial report PDF completely offline.
class GenerateExecutiveFinancialPdf {
  const GenerateExecutiveFinancialPdf();

  Future<Uint8List> call(ExecutiveReportData data) async {
    final doc = pw.Document(title: data.reportTitle);
    String fmt(int cents) => MoneyUnits.formatCents(cents, data.currencyCode);

    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(32),
        build: (context) => [
          pw.Header(
            level: 0,
            child: pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Text(
                      data.reportTitle,
                      style: pw.TextStyle(
                        fontSize: 20,
                        fontWeight: pw.FontWeight.bold,
                      ),
                    ),
                    pw.SizedBox(height: 4),
                    pw.Text('Period: ${data.periodLabel}'),
                  ],
                ),
                pw.Text(
                  'Generated ${data.generatedAt.toIso8601String().substring(0, 10)}',
                  style: const pw.TextStyle(fontSize: 10),
                ),
              ],
            ),
          ),
          pw.SizedBox(height: 12),
          pw.Text(
            'Executive Summary',
            style: pw.TextStyle(fontSize: 14, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 8),
          pw.TableHelper.fromTextArray(
            headers: const ['Metric', 'Amount'],
            data: [
              ['Total Income', fmt(data.totalIncomeCents)],
              ['Total Expenses', fmt(data.totalExpenseCents)],
              ['Net Cash Flow', fmt(data.netCashFlowCents)],
              ['Net Worth', fmt(data.netWorthCents)],
              ['Total Debt', fmt(data.totalDebtCents)],
            ],
          ),
          if (data.categoryBreakdown.isNotEmpty) ...[
            pw.SizedBox(height: 18),
            pw.Text(
              'Category Budget Variance',
              style: pw.TextStyle(fontSize: 14, fontWeight: pw.FontWeight.bold),
            ),
            pw.SizedBox(height: 8),
            pw.TableHelper.fromTextArray(
              headers: const ['Category', 'Planned', 'Actual', 'Variance'],
              data: data.categoryBreakdown
                  .map(
                    (c) => [
                      c.categoryName,
                      fmt(c.budgetCents),
                      fmt(c.actualCents),
                      fmt(c.varianceCents),
                    ],
                  )
                  .toList(),
            ),
          ],
          if (data.savingsGoals.isNotEmpty) ...[
            pw.SizedBox(height: 18),
            pw.Text(
              'Savings Goals Progress',
              style: pw.TextStyle(fontSize: 14, fontWeight: pw.FontWeight.bold),
            ),
            pw.SizedBox(height: 8),
            pw.TableHelper.fromTextArray(
              headers: const ['Goal', 'Saved', 'Target', 'Progress'],
              data: data.savingsGoals
                  .map(
                    (g) => [
                      g.name,
                      fmt(g.currentCents),
                      fmt(g.targetCents),
                      '${g.progressPct.toStringAsFixed(1)}%',
                    ],
                  )
                  .toList(),
            ),
          ],
        ],
      ),
    );

    return doc.save();
  }
}
