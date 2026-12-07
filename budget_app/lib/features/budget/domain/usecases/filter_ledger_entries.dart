import '../entities/ledger_filter_criteria.dart';

/// Multi-faceted offline ledger entry filter.
class FilterLedgerEntries {
  const FilterLedgerEntries();

  List<LedgerEntrySnapshot> call({
    required List<LedgerEntrySnapshot> entries,
    required LedgerFilterCriteria criteria,
  }) {
    final normalizedQuery = criteria.query.trim().toLowerCase();
    return entries.where((entry) {
      if (normalizedQuery.isNotEmpty) {
        final descMatch = entry.description.toLowerCase().contains(
          normalizedQuery,
        );
        final vendorMatch = (entry.vendor ?? '').toLowerCase().contains(
          normalizedQuery,
        );
        if (!descMatch && !vendorMatch) return false;
      }

      if (criteria.minAmountCents != null &&
          entry.amountCents < criteria.minAmountCents!) {
        return false;
      }
      if (criteria.maxAmountCents != null &&
          entry.amountCents > criteria.maxAmountCents!) {
        return false;
      }
      if (criteria.startDate != null &&
          entry.date.isBefore(criteria.startDate!)) {
        return false;
      }
      if (criteria.endDate != null && entry.date.isAfter(criteria.endDate!)) {
        return false;
      }
      if (criteria.onlyIncome != null &&
          entry.isIncome != criteria.onlyIncome!) {
        return false;
      }
      if (criteria.onlyActual != null &&
          entry.isPotential == criteria.onlyActual!) {
        return false;
      }
      if (criteria.categoryId != null &&
          entry.categoryId != criteria.categoryId) {
        return false;
      }
      if (criteria.accountId != null && entry.accountId != criteria.accountId) {
        return false;
      }
      if (criteria.requiredTagIds.isNotEmpty) {
        final entryTagSet = entry.tagIds.toSet();
        if (!criteria.requiredTagIds.every(entryTagSet.contains)) {
          return false;
        }
      }
      return true;
    }).toList();
  }
}
