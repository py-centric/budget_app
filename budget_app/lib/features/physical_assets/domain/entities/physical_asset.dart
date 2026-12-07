import 'package:equatable/equatable.dart';

enum PhysicalAssetCategory {
  vehicle('vehicle', 'Commercial Vehicles & Fleet', 8),
  machinery('machinery', 'Industrial Machinery & Plant', 10),
  equipment('equipment', 'Production & Studio Equipment', 5),
  realProperty('real_property', 'Fixtures & Leasehold Improvements', 15),
  technology('technology', 'Compute & Server Hardware', 4);

  final String storageKey;
  final String label;
  final int defaultUsefulLifeYears;

  const PhysicalAssetCategory(
    this.storageKey,
    this.label,
    this.defaultUsefulLifeYears,
  );

  static PhysicalAssetCategory fromStorage(String value) {
    return PhysicalAssetCategory.values.firstWhere(
      (c) => c.storageKey == value,
      orElse: () => PhysicalAssetCategory.equipment,
    );
  }
}

enum DepreciationMethod {
  straightLine('straight_line', 'Straight-Line (SL)'),
  doubleDeclining('double_declining', 'Double-Declining Balance (DDB)'),
  sumOfYearsDigits('sum_of_years_digits', 'Sum-of-Years-Digits (SYD)');

  final String storageKey;
  final String label;

  const DepreciationMethod(this.storageKey, this.label);

  static DepreciationMethod fromStorage(String value) {
    return DepreciationMethod.values.firstWhere(
      (m) => m.storageKey == value,
      orElse: () => DepreciationMethod.straightLine,
    );
  }
}

class DepreciationRecord extends Equatable {
  final String id;
  final String assetId;
  final int fiscalYear;
  final int amountCents;
  final DateTime recordedDate;
  final String? ledgerTransactionId;
  final String? note;

  const DepreciationRecord({
    required this.id,
    required this.assetId,
    required this.fiscalYear,
    required this.amountCents,
    required this.recordedDate,
    this.ledgerTransactionId,
    this.note,
  });

  factory DepreciationRecord.fromMap(Map<String, dynamic> map) {
    return DepreciationRecord(
      id: map['id'] as String,
      assetId: map['asset_id'] as String,
      fiscalYear: map['fiscal_year'] as int,
      amountCents: map['amount_cents'] as int,
      recordedDate: DateTime.parse(map['recorded_date'] as String),
      ledgerTransactionId: map['ledger_transaction_id'] as String?,
      note: map['note'] as String?,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'asset_id': assetId,
      'fiscal_year': fiscalYear,
      'amount_cents': amountCents,
      'recorded_date': recordedDate.toIso8601String().substring(0, 10),
      'ledger_transaction_id': ledgerTransactionId,
      'note': note,
    };
  }

  @override
  List<Object?> get props => [
    id,
    assetId,
    fiscalYear,
    amountCents,
    recordedDate,
    ledgerTransactionId,
    note,
  ];
}

class PhysicalAsset extends Equatable {
  final String id;
  final String name;
  final PhysicalAssetCategory category;
  final String? serialOrIdentifier;
  final DateTime purchaseDate;
  final int purchaseCostCents;
  final int salvageValueCents;
  final int usefulLifeYears;
  final DepreciationMethod depreciationMethod;
  final String expenseCategoryId;
  final String accountId;
  final List<DepreciationRecord> depreciationRecords;
  final String? notes;

  const PhysicalAsset({
    required this.id,
    required this.name,
    required this.category,
    this.serialOrIdentifier,
    required this.purchaseDate,
    required this.purchaseCostCents,
    required this.salvageValueCents,
    required this.usefulLifeYears,
    required this.depreciationMethod,
    required this.expenseCategoryId,
    required this.accountId,
    this.depreciationRecords = const [],
    this.notes,
  });

  factory PhysicalAsset.fromMap(
    Map<String, dynamic> map, {
    List<DepreciationRecord> records = const [],
  }) {
    return PhysicalAsset(
      id: map['id'] as String,
      name: map['name'] as String,
      category: PhysicalAssetCategory.fromStorage(map['category'] as String),
      serialOrIdentifier: map['serial_or_identifier'] as String?,
      purchaseDate: DateTime.parse(map['purchase_date'] as String),
      purchaseCostCents: map['purchase_cost_cents'] as int,
      salvageValueCents: map['salvage_value_cents'] as int? ?? 0,
      usefulLifeYears: map['useful_life_years'] as int? ?? 5,
      depreciationMethod: DepreciationMethod.fromStorage(
        map['depreciation_method'] as String? ?? 'straight_line',
      ),
      expenseCategoryId: map['expense_category_id'] as String,
      accountId: map['account_id'] as String,
      depreciationRecords: records,
      notes: map['notes'] as String?,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'name': name,
      'category': category.storageKey,
      'serial_or_identifier': serialOrIdentifier,
      'purchase_date': purchaseDate.toIso8601String().substring(0, 10),
      'purchase_cost_cents': purchaseCostCents,
      'salvage_value_cents': salvageValueCents,
      'useful_life_years': usefulLifeYears,
      'depreciation_method': depreciationMethod.storageKey,
      'expense_category_id': expenseCategoryId,
      'account_id': accountId,
      'notes': notes,
    };
  }

  @override
  List<Object?> get props => [
    id,
    name,
    category,
    serialOrIdentifier,
    purchaseDate,
    purchaseCostCents,
    salvageValueCents,
    usefulLifeYears,
    depreciationMethod,
    expenseCategoryId,
    accountId,
    depreciationRecords,
    notes,
  ];
}
