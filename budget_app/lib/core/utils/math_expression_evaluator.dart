import 'money_units.dart';

/// Safe recursive-descent arithmetic expression evaluator supporting
/// +, -, *, /, unary minus, decimals, commas, and parentheses.
class MathExpressionEvaluator {
  MathExpressionEvaluator._();

  /// Evaluates [expression] and returns the result as integer cents,
  /// or null if the expression is malformed or divides by zero.
  static int? evaluateToCents(String expression) {
    final value = evaluate(expression);
    if (value == null || !value.isFinite) return null;
    return MoneyUnits.toCents(value);
  }

  /// Evaluates [expression] to a finite double, or null if invalid.
  static double? evaluate(String expression) {
    final cleaned = expression.replaceAll(',', '').replaceAll(' ', '').trim();
    if (cleaned.isEmpty) return null;

    final parser = _Parser(cleaned);
    try {
      final result = parser.parseExpression();
      if (!parser.isAtEnd || !result.isFinite) return null;
      return result;
    } on FormatException {
      return null;
    }
  }
}

class _Parser {
  final String _input;
  int _pos = 0;

  _Parser(this._input);

  bool get isAtEnd => _pos >= _input.length;

  String get _current => _input[_pos];

  double parseExpression() {
    var value = _parseTerm();
    while (!isAtEnd && (_current == '+' || _current == '-')) {
      final op = _input[_pos++];
      final right = _parseTerm();
      value = op == '+' ? value + right : value - right;
    }
    return value;
  }

  double _parseTerm() {
    var value = _parseFactor();
    while (!isAtEnd && (_current == '*' || _current == '/')) {
      final op = _input[_pos++];
      final right = _parseFactor();
      if (op == '/') {
        if (right == 0) {
          throw const FormatException('Division by zero');
        }
        value /= right;
      } else {
        value *= right;
      }
    }
    return value;
  }

  double _parseFactor() {
    if (isAtEnd) {
      throw const FormatException('Unexpected end of expression');
    }
    if (_current == '+') {
      _pos++;
      return _parseFactor();
    }
    if (_current == '-') {
      _pos++;
      return -_parseFactor();
    }
    if (_current == '(') {
      _pos++;
      final value = parseExpression();
      if (isAtEnd || _current != ')') {
        throw const FormatException('Missing closing parenthesis');
      }
      _pos++;
      return value;
    }
    return _parseNumber();
  }

  double _parseNumber() {
    final start = _pos;
    var hasDot = false;
    while (!isAtEnd) {
      final ch = _current;
      if (ch.codeUnitAt(0) >= 48 && ch.codeUnitAt(0) <= 57) {
        _pos++;
      } else if (ch == '.' && !hasDot) {
        hasDot = true;
        _pos++;
      } else {
        break;
      }
    }
    if (_pos == start) {
      throw FormatException('Unexpected character at $_pos');
    }
    final slice = _input.substring(start, _pos);
    final parsed = double.tryParse(slice);
    if (parsed == null) {
      throw FormatException('Invalid number $slice');
    }
    return parsed;
  }
}
