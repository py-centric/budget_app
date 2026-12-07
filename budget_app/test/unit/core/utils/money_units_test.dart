import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/core/utils/money_units.dart';

void main() {
  group('MoneyUnits', () {
    test('converts double major units to integer cents deterministically', () {
      expect(MoneyUnits.toCents(0), 0);
      expect(MoneyUnits.toCents(19.99), 1999);
      expect(MoneyUnits.toCents(1234.567), 123457);
      expect(MoneyUnits.toCents(-42.5), -4250);
      expect(MoneyUnits.toCents(0.1 + 0.2), 30);
    });

    test('handles NaN and infinite values safely', () {
      expect(MoneyUnits.toCents(double.nan), 0);
      expect(MoneyUnits.toCents(double.infinity), 0);
      expect(MoneyUnits.toCents(double.negativeInfinity), 0);
    });

    test('converts integer cents back to double major units', () {
      expect(MoneyUnits.fromCents(0), 0.0);
      expect(MoneyUnits.fromCents(1999), 19.99);
      expect(MoneyUnits.fromCents(-4250), -42.5);
    });

    test('computes integer percentage of cents accurately', () {
      expect(MoneyUnits.percentOfCents(10000, 15.0), 1500);
      expect(MoneyUnits.percentOfCents(10000, 7.5), 750);
      expect(MoneyUnits.percentOfCents(333, 10.0), 33);
      expect(MoneyUnits.percentOfCents(0, 25.0), 0);
    });

    test('formats cents with currency code and 2 decimal places', () {
      expect(MoneyUnits.formatCents(125050, 'USD'), 'USD 1250.50');
      expect(MoneyUnits.formatCents(-995, 'ZAR'), '-ZAR 9.95');
      expect(MoneyUnits.formatCents(0, 'EUR'), 'EUR 0.00');
    });

    test('parses decimal strings directly to exact integer cents', () {
      expect(
        MoneyUnits.parseDecimalToCents('90071992547409.93'),
        9007199254740993,
      );
      expect(MoneyUnits.parseDecimalToCents('1.005'), 101);
      expect(MoneyUnits.parseDecimalToCents('2.675'), 268);
      expect(MoneyUnits.parseDecimalToCents('-1.005'), -101);
      expect(MoneyUnits.parseDecimalToCents('1.0049'), 100);
      expect(MoneyUnits.parseDecimalToCents('1.995'), 200);
      expect(MoneyUnits.parseDecimalToCents('12.5'), 1250);
      expect(MoneyUnits.parseDecimalToCents('-42.5'), -4250);
      expect(MoneyUnits.parseDecimalToCents('.50'), 50);
      expect(MoneyUnits.parseDecimalToCents('10.'), 1000);
      expect(MoneyUnits.parseDecimalToCents(' +7 '), 700);
      expect(MoneyUnits.parseDecimalToCents('0'), 0);
      expect(MoneyUnits.parseDecimalToCents('-0.00'), 0);
    });

    test('returns null on empty, malformed, or overflowing decimal inputs', () {
      expect(MoneyUnits.parseDecimalToCents(''), isNull);
      expect(MoneyUnits.parseDecimalToCents('   '), isNull);
      expect(MoneyUnits.parseDecimalToCents('abc'), isNull);
      expect(MoneyUnits.parseDecimalToCents('NaN'), isNull);
      expect(MoneyUnits.parseDecimalToCents('1e5'), isNull);
      expect(MoneyUnits.parseDecimalToCents('1.2.3'), isNull);
      expect(MoneyUnits.parseDecimalToCents('92233720368547758.08'), isNull);
      expect(MoneyUnits.parseDecimalToCents('-92233720368547758.09'), isNull);
    });

    test('formats cents as plain 2-decimal string without double math', () {
      expect(MoneyUnits.formatCentsPlain(62550), '625.50');
      expect(MoneyUnits.formatCentsPlain(-995), '-9.95');
      expect(MoneyUnits.formatCentsPlain(0), '0.00');
      expect(MoneyUnits.formatCentsPlain(5), '0.05');
      expect(
        MoneyUnits.formatCentsPlain(9007199254740993),
        '90071992547409.93',
      );
    });
  });
}
