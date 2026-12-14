import 'package:budget_app/features/reconciliation/domain/receipt_shoebox_analyzer.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('ReceiptShoeboxAnalyzer', () {
    test('normalizeMerchant strips trailing store and card references', () {
      expect(
        ReceiptShoeboxAnalyzer.normalizeMerchant(
          '  Woolworths   Sandton  #4021 ',
        ),
        'Woolworths Sandton',
      );
      expect(
        ReceiptShoeboxAnalyzer.normalizeMerchant('Checkers ****1234'),
        'Checkers',
      );
      expect(
        ReceiptShoeboxAnalyzer.normalizeMerchant('   '),
        'Unknown Merchant',
      );
    });

    test(
      'detects cross-source duplicates and keeps integer-cent totals exact',
      () {
        const items = [
          ReceiptLineItem(
            id: 'rcpt-1',
            isoDate: '2026-11-10',
            rawMerchant: 'Woolworths Sandton #4021',
            category: 'Meals',
            amountCents: 23000,
            taxCents: 3000,
            sourceType: ReceiptSourceType.manualUpload,
            hasProofAttachment: true,
          ),
          ReceiptLineItem(
            id: 'rcpt-2',
            isoDate: '2026-11-10',
            rawMerchant: 'woolworths sandton',
            category: 'Meals',
            amountCents: 23000,
            taxCents: 3000,
            sourceType: ReceiptSourceType.localEmailAttachment,
            hasProofAttachment: false,
          ),
          ReceiptLineItem(
            id: 'rcpt-3',
            isoDate: '2026-11-12',
            rawMerchant: 'Hetzner Cloud',
            category: 'Office',
            amountCents: 600000,
            taxCents: 78261,
            sourceType: ReceiptSourceType.bankCsvImport,
            hasProofAttachment: false,
          ),
        ];

        final summary = ReceiptShoeboxAnalyzer.analyze(items);
        expect(summary.totalReceipts, 3);
        expect(summary.duplicateCount, 1);
        expect(summary.uniqueSpendCents, 623000);
        expect(summary.uniqueTaxCents, 81261);
        expect(summary.categoryTotalsCents['Meals'], 23000);
        expect(summary.categoryTotalsCents['Office'], 600000);

        final dup = summary.analyzed[1];
        expect(dup.isDuplicate, isTrue);
        expect(dup.duplicateOfId, 'rcpt-1');
        expect(
          dup.flags,
          containsAll([
            ReceiptAuditFlag.verifiedDuplicate,
            ReceiptAuditFlag.crossSourceDuplicate,
          ]),
        );

        final outlier = summary.analyzed[2];
        expect(
          outlier.flags,
          containsAll([
            ReceiptAuditFlag.missingTaxReceipt,
            ReceiptAuditFlag.highValueOutlier,
          ]),
        );
      },
    );
  });
}
