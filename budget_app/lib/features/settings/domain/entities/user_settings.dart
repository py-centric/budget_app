import 'package:equatable/equatable.dart';

/// Workspace-level Auto-Tax, VAT, and Business PAYE configuration.
/// Pure domain entity persisted inside [UserSettings].
class AutoTaxSettings extends Equatable {
  final bool autoVatEnabled;
  final int vatRateBps;
  final bool vatInclusive;
  final bool trackInputVat;
  final int incomeTaxReserveBps;
  final bool businessPayeEnabled;
  final bool includeEmployerSdl;

  const AutoTaxSettings({
    this.autoVatEnabled = false,
    this.vatRateBps = 1500,
    this.vatInclusive = true,
    this.trackInputVat = true,
    this.incomeTaxReserveBps = 0,
    this.businessPayeEnabled = false,
    this.includeEmployerSdl = true,
  });

  factory AutoTaxSettings.fromMap(Map<String, dynamic>? map) {
    if (map == null) return const AutoTaxSettings();
    return AutoTaxSettings(
      autoVatEnabled: map['autoVatEnabled'] as bool? ?? false,
      vatRateBps: (map['vatRateBps'] as int? ?? 1500).clamp(0, 5000),
      vatInclusive: map['vatInclusive'] as bool? ?? true,
      trackInputVat: map['trackInputVat'] as bool? ?? true,
      incomeTaxReserveBps:
          (map['incomeTaxReserveBps'] as int? ?? 0).clamp(0, 5000),
      businessPayeEnabled: map['businessPayeEnabled'] as bool? ?? false,
      includeEmployerSdl: map['includeEmployerSdl'] as bool? ?? true,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'autoVatEnabled': autoVatEnabled,
      'vatRateBps': vatRateBps,
      'vatInclusive': vatInclusive,
      'trackInputVat': trackInputVat,
      'incomeTaxReserveBps': incomeTaxReserveBps,
      'businessPayeEnabled': businessPayeEnabled,
      'includeEmployerSdl': includeEmployerSdl,
    };
  }

  AutoTaxSettings copyWith({
    bool? autoVatEnabled,
    int? vatRateBps,
    bool? vatInclusive,
    bool? trackInputVat,
    int? incomeTaxReserveBps,
    bool? businessPayeEnabled,
    bool? includeEmployerSdl,
  }) {
    return AutoTaxSettings(
      autoVatEnabled: autoVatEnabled ?? this.autoVatEnabled,
      vatRateBps: vatRateBps ?? this.vatRateBps,
      vatInclusive: vatInclusive ?? this.vatInclusive,
      trackInputVat: trackInputVat ?? this.trackInputVat,
      incomeTaxReserveBps: incomeTaxReserveBps ?? this.incomeTaxReserveBps,
      businessPayeEnabled: businessPayeEnabled ?? this.businessPayeEnabled,
      includeEmployerSdl: includeEmployerSdl ?? this.includeEmployerSdl,
    );
  }

  @override
  List<Object?> get props => [
    autoVatEnabled,
    vatRateBps,
    vatInclusive,
    trackInputVat,
    incomeTaxReserveBps,
    businessPayeEnabled,
    includeEmployerSdl,
  ];
}

/// Domain entity for application-wide user settings.
/// Pure domain layer (no data-layer dependencies).
class UserSettings extends Equatable {
  final int weekStartDay;
  final String defaultProjectionHorizon;
  final String currencyCode;
  final String themeMode;
  final int seedColor;
  final int incomeColor;
  final int expenseColor;
  final String accentSeedKey;
  final String languageCode;
  final bool reduceMotion;
  final String densityMode;
  final AutoTaxSettings autoTax;

  const UserSettings({
    this.weekStartDay = 1,
    this.defaultProjectionHorizon = 'MONTH',
    this.currencyCode = 'USD',
    this.themeMode = 'system',
    this.seedColor = 0xFF4CAF50,
    this.incomeColor = 0xFF4CAF50,
    this.expenseColor = 0xFFF44336,
    this.accentSeedKey = 'cobalt',
    this.languageCode = 'en',
    this.reduceMotion = false,
    this.densityMode = 'balanced',
    this.autoTax = const AutoTaxSettings(),
  });

  factory UserSettings.fromMap(Map<String, dynamic> map) {
    return UserSettings(
      weekStartDay: map['weekStartDay'] as int? ?? 1,
      defaultProjectionHorizon:
          map['defaultProjectionHorizon'] as String? ?? 'MONTH',
      currencyCode: map['currencyCode'] as String? ?? 'USD',
      themeMode: map['themeMode'] as String? ?? 'system',
      seedColor: map['seedColor'] as int? ?? 0xFF4CAF50,
      incomeColor: map['incomeColor'] as int? ?? 0xFF4CAF50,
      expenseColor: map['expenseColor'] as int? ?? 0xFFF44336,
      accentSeedKey: map['accentSeedKey'] as String? ?? 'cobalt',
      languageCode: map['languageCode'] as String? ?? 'en',
      reduceMotion: map['reduceMotion'] as bool? ?? false,
      densityMode: map['densityMode'] as String? ?? 'balanced',
      autoTax: AutoTaxSettings.fromMap(
        map['autoTax'] is Map<String, dynamic>
            ? map['autoTax'] as Map<String, dynamic>
            : null,
      ),
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'weekStartDay': weekStartDay,
      'defaultProjectionHorizon': defaultProjectionHorizon,
      'currencyCode': currencyCode,
      'themeMode': themeMode,
      'seedColor': seedColor,
      'incomeColor': incomeColor,
      'expenseColor': expenseColor,
      'accentSeedKey': accentSeedKey,
      'languageCode': languageCode,
      'reduceMotion': reduceMotion,
      'densityMode': densityMode,
      'autoTax': autoTax.toMap(),
    };
  }

  UserSettings copyWith({
    int? weekStartDay,
    String? defaultProjectionHorizon,
    String? currencyCode,
    String? themeMode,
    int? seedColor,
    int? incomeColor,
    int? expenseColor,
    String? accentSeedKey,
    String? languageCode,
    bool? reduceMotion,
    String? densityMode,
    AutoTaxSettings? autoTax,
  }) {
    return UserSettings(
      weekStartDay: weekStartDay ?? this.weekStartDay,
      defaultProjectionHorizon:
          defaultProjectionHorizon ?? this.defaultProjectionHorizon,
      currencyCode: currencyCode ?? this.currencyCode,
      themeMode: themeMode ?? this.themeMode,
      seedColor: seedColor ?? this.seedColor,
      incomeColor: incomeColor ?? this.incomeColor,
      expenseColor: expenseColor ?? this.expenseColor,
      accentSeedKey: accentSeedKey ?? this.accentSeedKey,
      languageCode: languageCode ?? this.languageCode,
      reduceMotion: reduceMotion ?? this.reduceMotion,
      densityMode: densityMode ?? this.densityMode,
      autoTax: autoTax ?? this.autoTax,
    );
  }

  @override
  List<Object?> get props => [
    weekStartDay,
    defaultProjectionHorizon,
    currencyCode,
    themeMode,
    seedColor,
    incomeColor,
    expenseColor,
    accentSeedKey,
    languageCode,
    reduceMotion,
    densityMode,
    autoTax,
  ];
}
