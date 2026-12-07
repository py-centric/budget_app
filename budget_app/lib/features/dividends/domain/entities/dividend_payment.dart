import 'package:equatable/equatable.dart';

enum DividendFrequency {
  monthly('monthly', 12),
  quarterly('quarterly', 4),
  semiAnnual('semi_annual', 2),
  annual('annual', 1),
  special('special', 1);

  final String storageKey;
  final int periodsPerYear;
  const DividendFrequency(this.storageKey, this.periodsPerYear);

  static DividendFrequency fromStorage(String value) {
    return DividendFrequency.values.firstWhere(
      (f) => f.storageKey == value,
      orElse: () => DividendFrequency.quarterly,
    );
  }
}

class DividendPayment extends Equatable {
  final String id;
  final String? investmentId;
  final String symbol;
  final String assetName;
  final int amountCents;
  final int taxWithheldCents;
  final int netAmountCents;
  final double? sharesHeld;
  final int? dividendPerShareCents;
  final DateTime paymentDate;
  final DividendFrequency frequency;
  final bool reinvested;
  final String accountId;
  final String? ledgerTransactionId;
  final String? scheduleId;
  final String? notes;

  const DividendPayment({
    required this.id,
    this.investmentId,
    required this.symbol,
    required this.assetName,
    required this.amountCents,
    this.taxWithheldCents = 0,
    required this.netAmountCents,
    this.sharesHeld,
    this.dividendPerShareCents,
    required this.paymentDate,
    required this.frequency,
    this.reinvested = false,
    required this.accountId,
    this.ledgerTransactionId,
    this.scheduleId,
    this.notes,
  });

  factory DividendPayment.fromMap(Map<String, dynamic> map) {
    return DividendPayment(
      id: map['id'] as String,
      investmentId: map['investment_id'] as String?,
      symbol: map['symbol'] as String,
      assetName: map['asset_name'] as String,
      amountCents: map['amount_cents'] as int,
      taxWithheldCents: map['tax_withheld_cents'] as int? ?? 0,
      netAmountCents: map['net_amount_cents'] as int,
      sharesHeld: (map['shares_held'] as num?)?.toDouble(),
      dividendPerShareCents: map['dividend_per_share_cents'] as int?,
      paymentDate: DateTime.parse(map['payment_date'] as String),
      frequency: DividendFrequency.fromStorage(map['frequency'] as String),
      reinvested: (map['reinvested'] as int? ?? 0) == 1,
      accountId: map['account_id'] as String,
      ledgerTransactionId: map['ledger_transaction_id'] as String?,
      scheduleId: map['schedule_id'] as String?,
      notes: map['notes'] as String?,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'investment_id': investmentId,
      'symbol': symbol,
      'asset_name': assetName,
      'amount_cents': amountCents,
      'tax_withheld_cents': taxWithheldCents,
      'net_amount_cents': netAmountCents,
      'shares_held': sharesHeld,
      'dividend_per_share_cents': dividendPerShareCents,
      'payment_date': paymentDate.toIso8601String().substring(0, 10),
      'frequency': frequency.storageKey,
      'reinvested': reinvested ? 1 : 0,
      'account_id': accountId,
      'ledger_transaction_id': ledgerTransactionId,
      'schedule_id': scheduleId,
      'notes': notes,
    };
  }

  @override
  List<Object?> get props => [
    id,
    investmentId,
    symbol,
    assetName,
    amountCents,
    taxWithheldCents,
    netAmountCents,
    sharesHeld,
    dividendPerShareCents,
    paymentDate,
    frequency,
    reinvested,
    accountId,
    ledgerTransactionId,
    scheduleId,
    notes,
  ];
}
