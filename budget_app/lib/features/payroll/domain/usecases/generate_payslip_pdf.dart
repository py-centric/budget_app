import 'dart:typed_data';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:budget_app/core/utils/money_units.dart';
import '../entities/payslip.dart';

/// Generates an A4 offline PDF payslip document.
class GeneratePayslipPdf {
  const GeneratePayslipPdf();

  Future<Uint8List> call(Payslip payslip, {required String companyName}) async {
    final doc = pw.Document(title: 'Payslip ${payslip.payslipNumber}');
    String fmt(int cents) => MoneyUnits.formatCents(cents, payslip.currency);

    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(32),
        build: (context) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Text(
                      companyName,
                      style: pw.TextStyle(
                        fontSize: 18,
                        fontWeight: pw.FontWeight.bold,
                      ),
                    ),
                    pw.Text('PAYSLIP ${payslip.payslipNumber}'),
                  ],
                ),
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.end,
                  children: [
                    pw.Text('Period: ${payslip.periodMonth}'),
                    pw.Text(
                      'Pay Date: ${payslip.payDate.toIso8601String().substring(0, 10)}',
                    ),
                  ],
                ),
              ],
            ),
            pw.Divider(height: 24),
            pw.Text(
              'Employee: ${payslip.employeeName} (${payslip.employeeCode})',
              style: pw.TextStyle(fontWeight: pw.FontWeight.bold),
            ),
            pw.Text(
              'Role: ${payslip.roleTitle} | Tax: ${payslip.taxSchedule.label}',
            ),
            pw.SizedBox(height: 16),
            pw.TableHelper.fromTextArray(
              headers: const ['Earnings / Deductions', 'Amount'],
              data: [
                ['Base Pay', fmt(payslip.basePayCents)],
                if (payslip.overtimePayCents > 0)
                  ['Overtime Pay', fmt(payslip.overtimePayCents)],
                if (payslip.bonusPayCents > 0)
                  ['Bonus', fmt(payslip.bonusPayCents)],
                if (payslip.allowancesCents > 0)
                  ['Allowances', fmt(payslip.allowancesCents)],
                ['Total Gross Earnings', fmt(payslip.totalGrossCents)],
                ['PAYE Income Tax', '-${fmt(payslip.incomeTaxPayeCents)}'],
                [
                  'Employee Social Levy',
                  '-${fmt(payslip.employeeSocialLevyCents)}',
                ],
                if (payslip.pensionDeductionCents > 0)
                  ['Pension', '-${fmt(payslip.pensionDeductionCents)}'],
                if (payslip.medicalDeductionCents > 0)
                  [
                    'Medical / Benefits',
                    '-${fmt(payslip.medicalDeductionCents)}',
                  ],
                ['Total Deductions', '-${fmt(payslip.totalDeductionsCents)}'],
                ['NET PAY', fmt(payslip.netPayCents)],
              ],
            ),
            pw.SizedBox(height: 16),
            pw.Text(
              'YTD Gross: ${fmt(payslip.ytdGrossCents)} | '
              'YTD Tax: ${fmt(payslip.ytdTaxCents)} | '
              'YTD Net: ${fmt(payslip.ytdNetCents)}',
              style: const pw.TextStyle(fontSize: 10),
            ),
          ],
        ),
      ),
    );

    return doc.save();
  }
}
