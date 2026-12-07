import 'package:equatable/equatable.dart';
import 'dividend_payment.dart';

class DividendSchedule extends Equatable {
  final String id;
  final String? investmentId;
  final String symbol;
  final String assetName;
  final DividendFrequency frequency;
  final int amountPerDistributionCents;
  final int? dividendPerShareCents;
  final double? shares;
  final DateTime nextPaymentDate;
  final bool reinvested;
  final String accountId;
  final bool active;
  final DateTime? lastLoggedDate;
  final String? notes;

  const DividendSchedule({
    required this.id,
    this.investmentId,
    required this.symbol,
    required this.assetName,
    required this.frequency,
    required this.amountPerDistributionCents,
    this.dividendPerShareCents,
    this.shares,
    required this.nextPaymentDate,
    this.reinvested = false,
    required this.accountId,
    this.active = true,
    this.lastLoggedDate,
    this.notes,
  });

  factory DividendSchedule.fromMap(Map<String, dynamic> map) {
    return DividendSchedule(
      id: map['id'] as String,
      investmentId: map['investment_id'] as String?,
      symbol: map['symbol'] as String,
      assetName: map['asset_name'] as String,
      frequency: DividendFrequency.fromStorage(map['frequency'] as String),
      amountPerDistributionCents: map['amount_per_dist_cents'] as int,
      dividendPerShareCents: map['dividend_per_share_cents'] as int?,
      shares: (map['shares'] as num?)?.toDouble(),
      nextPaymentDate: DateTime.parse(map['next_payment_date'] as String),
      reinvested: (map['reinvested'] as int? ?? 0) == 1,
      accountId: map['account_id'] as String,
      active: (map['active'] as int? ?? 1) == 1,
      lastLoggedDate: map['last_logged_date'] != null
          ? DateTime.parse(map['last_logged_date'] as String)
          : null,
      notes: map['notes'] as String?,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'investment_id': investmentId,
      'symbol': symbol,
      'asset_name': assetName,
      'frequency': frequency.storageKey,
      'amount_per_dist_cents': amountPerDistributionCents,
      'dividend_per_share_cents': dividendPerShareCents,
      'shares': shares,
      'next_payment_date': nextPaymentDate.toIso8601String().substring(0, 10),
      'reinvested': reinvested ? 1 : 0,
      'account_id': accountId,
      'active': active ? 1 : 0,
      'last_logged_date': lastLoggedDate?.toIso8601String().substring(0, 10),
      'notes': notes,
    };
  }

  DividendSchedule copyWith({
    DateTime? nextPaymentDate,
    DateTime? lastLoggedDate,
    bool? active,
  }) {
    return DividendSchedule(
      id: id,
      investmentId: investmentId,
      symbol: symbol,
      assetName: assetName,
      frequency: frequency,
      amountPerDistributionCents: amountPerDistributionCents,
      dividendPerShareCents: dividendPerShareCents,
      shares: shares,
      nextPaymentDate: nextPaymentDate ?? this.nextPaymentDate,
      reinvested: reinvested,
      accountId: accountId,
      active: active ?? this.active,
      lastLoggedDate: lastLoggedDate ?? this.lastLoggedDate,
      notes: notes,
    );
  }

  @override
  List<Object?> get props => [
    id,
    investmentId,
    symbol,
    assetName,
    frequency,
    amountPerDistributionCents,
    dividendPerShareCents,
    shares,
    nextPaymentDate,
    reinvested,
    accountId,
    active,
    lastLoggedDate,
    notes,
  ];
}
