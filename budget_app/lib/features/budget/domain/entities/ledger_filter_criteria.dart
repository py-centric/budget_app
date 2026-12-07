import 'package:equatable/equatable.dart';

class LedgerEntrySnapshot extends Equatable {
  final String id;
  final String description;
  final String? vendor;
  final int amountCents;
  final DateTime date;
  final bool isIncome;
  final bool isPotential;
  final String? categoryId;
  final String? accountId;
  final List<String> tagIds;

  const LedgerEntrySnapshot({
    required this.id,
    required this.description,
    this.vendor,
    required this.amountCents,
    required this.date,
    required this.isIncome,
    required this.isPotential,
    this.categoryId,
    this.accountId,
    this.tagIds = const [],
  });

  @override
  List<Object?> get props => [
    id,
    description,
    vendor,
    amountCents,
    date,
    isIncome,
    isPotential,
    categoryId,
    accountId,
    tagIds,
  ];
}

class LedgerFilterCriteria extends Equatable {
  final String query;
  final int? minAmountCents;
  final int? maxAmountCents;
  final DateTime? startDate;
  final DateTime? endDate;
  final bool? onlyIncome;
  final bool? onlyActual;
  final String? categoryId;
  final String? accountId;
  final Set<String> requiredTagIds;

  const LedgerFilterCriteria({
    this.query = '',
    this.minAmountCents,
    this.maxAmountCents,
    this.startDate,
    this.endDate,
    this.onlyIncome,
    this.onlyActual,
    this.categoryId,
    this.accountId,
    this.requiredTagIds = const {},
  });

  bool get isEmpty =>
      query.trim().isEmpty &&
      minAmountCents == null &&
      maxAmountCents == null &&
      startDate == null &&
      endDate == null &&
      onlyIncome == null &&
      onlyActual == null &&
      categoryId == null &&
      accountId == null &&
      requiredTagIds.isEmpty;

  @override
  List<Object?> get props => [
    query,
    minAmountCents,
    maxAmountCents,
    startDate,
    endDate,
    onlyIncome,
    onlyActual,
    categoryId,
    accountId,
    requiredTagIds,
  ];
}
