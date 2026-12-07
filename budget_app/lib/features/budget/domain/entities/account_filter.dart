import 'package:flutter/foundation.dart';

class AccountFilter {
  final Set<String> selectedAccountIds;
  final bool includeUnassigned;

  const AccountFilter({
    this.selectedAccountIds = const {},
    this.includeUnassigned = false,
  });

  bool get isActive => selectedAccountIds.isNotEmpty || includeUnassigned;

  bool matches(String? accountId) {
    if (!isActive) return true;
    if (accountId == null) {
      return includeUnassigned;
    }
    return selectedAccountIds.contains(accountId);
  }

  AccountFilter copyWith({
    Set<String>? selectedAccountIds,
    bool? includeUnassigned,
  }) {
    return AccountFilter(
      selectedAccountIds: selectedAccountIds ?? this.selectedAccountIds,
      includeUnassigned: includeUnassigned ?? this.includeUnassigned,
    );
  }

  AccountFilter toggleAccount(String id) {
    final newSet = Set<String>.from(selectedAccountIds);
    if (newSet.contains(id)) {
      newSet.remove(id);
    } else {
      newSet.add(id);
    }
    return copyWith(selectedAccountIds: newSet);
  }

  AccountFilter toggleUnassigned() {
    return copyWith(includeUnassigned: !includeUnassigned);
  }

  AccountFilter clear() {
    return const AccountFilter();
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is AccountFilter &&
        setEquals(other.selectedAccountIds, selectedAccountIds) &&
        other.includeUnassigned == includeUnassigned;
  }

  @override
  int get hashCode =>
      Object.hash(Object.hashAll(selectedAccountIds), includeUnassigned);
}
