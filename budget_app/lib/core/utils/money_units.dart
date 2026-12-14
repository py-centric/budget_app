/// Pure integer minor-unit (cents) utilities ([INV-ZAR-CENTS]).
///
/// All newly introduced SQLite v30 tables and domain entities store currency
/// amounts as integer cents to prevent floating-point drift. Legacy v1-v29
/// tables using double/REAL bridge through [toCents] and [fromCents].
class MoneyUnits {
  MoneyUnits._();

  /// Converts a major-unit double amount to integer minor units (cents).
  static int toCents(double amount) {
    if (!amount.isFinite) return 0;
    return (amount * 100).round();
  }

  /// Converts integer minor units (cents) back to a major-unit double.
  static double fromCents(int cents) {
    return cents / 100.0;
  }

  /// Quantizes a legacy major-unit double to the nearest whole cent.
  ///
  /// The v1-v29 SQLite columns are REAL, so every persisted value must be an
  /// exact cent multiple (within double precision). Sums of cent-quantized
  /// doubles stay exact below 2^53 cents. New code must use integer cents
  /// directly instead of this bridge.
  static double quantizeMajorUnits(double amount) {
    if (!amount.isFinite) return 0;
    return (amount * 100).roundToDouble() / 100;
  }

  /// Computes a percentage of [cents] rounded to the nearest integer cent.
  static int percentOfCents(int cents, double ratePercent) {
    if (!ratePercent.isFinite || cents == 0) return 0;
    return ((cents * ratePercent) / 100.0).round();
  }

  static final RegExp _decimalPattern = RegExp(
    r'^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))$',
  );
  static final BigInt _maxInt64 = BigInt.parse('9223372036854775807');
  static final BigInt _minInt64 = BigInt.parse('-9223372036854775808');
  static final BigInt _hundred = BigInt.from(100);

  /// Parses a decimal string (e.g. "1250.50", "-42.5", "90071992547409.93", "1.005")
  /// directly into signed 64-bit integer minor cents without any floating-point math.
  /// Applies exact decimal half-away-from-zero rounding on the 3rd fractional digit.
  /// Returns null on invalid input or 64-bit integer overflow.
  static int? parseDecimalToCents(String input) {
    final trimmed = input.trim();
    if (trimmed.isEmpty) return null;
    final match = _decimalPattern.firstMatch(trimmed);
    if (match == null) return null;

    final isNegative = match.group(1) == '-';
    final majorStr = match.group(2) ?? '0';
    final fracStr = match.group(3) ?? match.group(4) ?? '';

    final major = BigInt.tryParse(majorStr);
    if (major == null) return null;

    final paddedFrac = fracStr.padRight(2, '0');
    final twoDigitMinor = int.parse(paddedFrac.substring(0, 2));
    var absCents = major * _hundred + BigInt.from(twoDigitMinor);

    if (fracStr.length > 2) {
      final thirdDigit = fracStr.codeUnitAt(2) - 48;
      if (thirdDigit >= 5) {
        absCents += BigInt.one;
      }
    }

    final signedCents = isNegative ? -absCents : absCents;
    if (signedCents > _maxInt64 || signedCents < _minInt64) {
      return null;
    }
    return signedCents.toInt();
  }

  /// Formats integer [cents] as a plain 2-decimal string without currency code
  /// using pure integer ~/ and % (zero double conversion).
  static String formatCentsPlain(int cents) {
    final isNegative = cents < 0;
    final absVal = BigInt.from(cents).abs();
    final major = absVal ~/ _hundred;
    final minor = (absVal % _hundred).toString().padLeft(2, '0');
    return '${isNegative ? '-' : ''}$major.$minor';
  }

  /// Formats integer [cents] with a currency code and 2 decimal places.
  static String formatCents(int cents, String currencyCode) {
    final plain = formatCentsPlain(cents);
    if (plain.startsWith('-')) {
      return '-$currencyCode ${plain.substring(1)}';
    }
    return '$currencyCode $plain';
  }
}
