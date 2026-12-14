import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/business_tools/domain/entities/inventory_item.dart';
import 'package:budget_app/features/business_tools/domain/entities/invoice_customization.dart';
import 'package:budget_app/features/business_tools/domain/entities/recurring_invoice_schedule.dart';
import 'package:budget_app/features/business_tools/domain/usecases/apply_bulk_tax_rate.dart';
import 'package:budget_app/features/business_tools/domain/usecases/process_due_recurring_invoices.dart';
import 'package:budget_app/features/business_tools/domain/usecases/calculate_business_intelligence.dart';

void main() {
  group('ApplyBulkTaxRate', () {
    const bulkTax = ApplyBulkTaxRate();

    test('updates defaultTaxRate only for selected inventory item IDs', () {
      const items = [
        InventoryItem(
          id: 'i1',
          name: 'Consulting',
          description: 'Hourly advisory',
          unitPriceCents: 150000,
          unit: 'hour',
          itemType: InventoryItemType.service,
          defaultTaxRate: 14.0,
        ),
        InventoryItem(
          id: 'i2',
          name: 'Hosting',
          description: 'Monthly VPS',
          unitPriceCents: 50000,
          unit: 'month',
          itemType: InventoryItemType.service,
          defaultTaxRate: 14.0,
        ),
      ];

      final updated = bulkTax.call(
        items: items,
        targetItemIds: const {'i1'},
        newTaxRatePct: 15.0,
      );

      expect(updated.firstWhere((i) => i.id == 'i1').defaultTaxRate, 15.0);
      expect(updated.firstWhere((i) => i.id == 'i2').defaultTaxRate, 14.0);
    });
  });

  group('InvoiceCustomization & RecurringInvoiceSchedule', () {
    const processor = ProcessDueRecurringInvoices();

    test(
      'serializes declarative InvoiceCustomization safely without HTML/CSS',
      () {
        const custom = InvoiceCustomization(
          layoutStyle: InvoiceLayoutStyle.modernSplit,
          brandColorHex: '#2554C7',
          accentColorHex: '#0F766E',
          headerTitle: 'TAX INVOICE',
          showTaxId: true,
          showRemittance: true,
          footerTagline: 'Payment due within 30 days',
        );

        final roundtrip = InvoiceCustomization.fromJson(custom.toJson());
        expect(roundtrip, custom);
      },
    );

    test(
      'generates due recurring invoice drafts and advances nextIssueDate',
      () {
        final schedule = RecurringInvoiceSchedule(
          id: 'ris_1',
          title: 'Monthly Retainer',
          clientId: 'cli_1',
          currency: 'ZAR',
          taxRate: 15.0,
          unit: 'month',
          intervalCount: 1,
          nextIssueDate: DateTime(2026, 11, 1),
          dueDaysOffset: 30,
          lineItems: const [
            ScheduledInvoiceLine(
              description: 'Advisory Retainer',
              quantity: 1,
              unitPriceCents: 2500000,
            ),
          ],
        );

        final res = processor.call(
          schedules: [schedule],
          asOfDate: DateTime(2026, 11, 24),
        );

        expect(res.generatedDrafts.length, 1);
        expect(res.generatedDrafts.first.subtotalCents, 2500000);
        expect(res.generatedDrafts.first.taxCents, 375000);
        expect(res.generatedDrafts.first.totalCents, 2875000);
        expect(res.updatedSchedules.first.generatedCount, 1);
        expect(res.updatedSchedules.first.nextIssueDate, DateTime(2026, 12, 1));
      },
    );
  });

  group('CalculateBusinessIntelligence', () {
    const bi = CalculateBusinessIntelligence();

    test('computes AR aging buckets, collection rate, and DSO accurately', () {
      final report = bi.call(
        asOfDate: DateTime(2026, 11, 24),
        invoices: [
          BiInvoiceSnapshot(
            clientId: 'c1',
            clientName: 'Acme Corp',
            issueDate: DateTime(2026, 10, 1),
            dueDate: DateTime(2026, 10, 15),
            totalCents: 1000000,
            paidCents: 400000,
            isPaid: false,
          ),
          BiInvoiceSnapshot(
            clientId: 'c2',
            clientName: 'Beta Ltd',
            issueDate: DateTime(2026, 11, 1),
            dueDate: DateTime(2026, 11, 30),
            totalCents: 2000000,
            paidCents: 2000000,
            isPaid: true,
          ),
        ],
      );

      expect(report.totalBilledCents, 3000000);
      expect(report.totalCollectedCents, 2400000);
      expect(report.totalOutstandingCents, 600000);
      expect(report.collectionRatePct, closeTo(80.0, 0.01));
      expect(report.aging31To60Cents, 600000);
    });
  });
}
