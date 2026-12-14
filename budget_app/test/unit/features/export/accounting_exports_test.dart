import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/export/domain/usecases/build_safe_csv.dart';
import 'package:budget_app/features/export/domain/usecases/export_xero_csv.dart';
import 'package:budget_app/features/export/domain/usecases/export_ledger_audit_pack.dart';

void main() {
  group('BuildSafeCsv', () {
    test(
      'neutralizes spreadsheet formula injection prefixes and escapes quotes',
      () {
        final csv = BuildSafeCsv.encode(
          headers: const ['Description', 'Amount'],
          rows: const [
            ['=CMD()', '100.00'],
            ['+SUM(A1:A2)', '50.00'],
            ['Normal "quoted", text', '25.50'],
          ],
        );

        expect(csv, contains("'=CMD()"));
        expect(csv, contains("'+SUM(A1:A2)"));
        expect(csv, contains('"Normal ""quoted"", text"'));
      },
    );
  });

  group('ExportXeroCsv', () {
    const xero = ExportXeroCsv();

    test('exports Xero Bank Statement CSV with exact header contract', () {
      final csv = xero.exportBankStatement(
        entries: [
          XeroBankLine(
            date: DateTime(2026, 11, 20),
            amountCents: -12550,
            payee: 'AWS Cloud',
            description: 'Monthly compute',
            reference: 'INV-900',
          ),
        ],
      );

      expect(
        csv.split('\n').first,
        '*Date,*Amount,Payee,Description,Reference,Cheque Number',
      );
      expect(
        csv,
        contains('2026-11-20,-125.50,AWS Cloud,Monthly compute,INV-900,'),
      );
    });
  });

  group('ExportLedgerAuditPack', () {
    const audit = ExportLedgerAuditPack();

    test(
      'generates deterministic SHA-256 checksum over canonical audit entries',
      () {
        final pack = audit.call(
          periodLabel: '2026-11',
          currencyCode: 'ZAR',
          entries: [
            AuditLedgerRow(
              id: 'tx_1',
              date: DateTime(2026, 11, 10),
              type: 'expense',
              description: 'Hosting',
              amountCents: 45000,
              category: 'Utilities',
            ),
          ],
        );

        expect(pack.sha256Checksum.length, 64);
        expect(pack.csvContent, contains('tx_1'));
        expect(pack.entryCount, 1);
      },
    );
  });
}
