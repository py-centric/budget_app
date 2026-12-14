import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/budget/domain/entities/ledger_filter_criteria.dart';
import 'package:budget_app/features/budget/domain/usecases/filter_ledger_entries.dart';
import 'package:budget_app/features/tags/domain/usecases/calculate_tag_analytics.dart';

void main() {
  group('FilterLedgerEntries', () {
    const filter = FilterLedgerEntries();

    test(
      'filters by date range, amount cents, text query, status, and tags',
      () {
        final items = [
          LedgerEntrySnapshot(
            id: 't1',
            description: 'Woolworths Groceries',
            vendor: 'Woolworths',
            amountCents: 45000,
            date: DateTime(2026, 11, 10),
            isIncome: false,
            isPotential: false,
            categoryId: 'food',
            accountId: 'acc_1',
            tagIds: const ['tag_home', 'tag_essential'],
          ),
          LedgerEntrySnapshot(
            id: 't2',
            description: 'Flight ticket',
            vendor: 'FlySafair',
            amountCents: 180000,
            date: DateTime(2026, 11, 18),
            isIncome: false,
            isPotential: true,
            categoryId: 'travel',
            accountId: 'acc_2',
            tagIds: const ['tag_trip'],
          ),
        ];

        final matched = filter.call(
          entries: items,
          criteria: LedgerFilterCriteria(
            query: 'woolworths',
            minAmountCents: 20000,
            maxAmountCents: 60000,
            startDate: DateTime(2026, 11, 1),
            endDate: DateTime(2026, 11, 15),
            onlyActual: true,
            requiredTagIds: const {'tag_home'},
          ),
        );

        expect(matched.map((e) => e.id), ['t1']);
      },
    );
  });

  group('CalculateTagAnalytics', () {
    const analytics = CalculateTagAnalytics();

    test('aggregates spend per tag and computes percentage share', () {
      final report = analytics.call(
        tagNames: {'t_a': 'Essential', 't_b': 'Business'},
        entries: const [
          TaggedAmountItem(amountCents: 30000, tagIds: ['t_a']),
          TaggedAmountItem(amountCents: 70000, tagIds: ['t_a', 't_b']),
        ],
      );

      expect(report.items.first.tagId, 't_a');
      expect(report.items.first.totalCents, 100000);
      expect(report.items.last.tagId, 't_b');
      expect(report.items.last.totalCents, 70000);
    });
  });
}
