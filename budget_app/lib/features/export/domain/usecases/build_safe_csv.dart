/// RFC-4180 CSV encoder with spreadsheet formula-injection protection.
class BuildSafeCsv {
  BuildSafeCsv._();

  static const _formulaPrefixes = {'=', '+', '-', '@', '\t', '\r'};

  static String encode({
    required List<String> headers,
    required List<List<String>> rows,
  }) {
    final buffer = StringBuffer();
    buffer.writeln(headers.map(_escapeCell).join(','));
    for (final row in rows) {
      buffer.writeln(row.map(_escapeCell).join(','));
    }
    return buffer.toString().trimRight();
  }

  static String _escapeCell(String raw) {
    var safe = raw;
    if (safe.isNotEmpty && _formulaPrefixes.contains(safe[0])) {
      final isSignedNumeric = RegExp(r'^[+-]?\d+(\.\d+)?$').hasMatch(safe);
      if (!isSignedNumeric) {
        safe = "'$safe";
      }
    }
    final needsQuotes =
        safe.contains(',') ||
        safe.contains('"') ||
        safe.contains('\n') ||
        safe.contains('\r');
    if (needsQuotes) {
      return '"${safe.replaceAll('"', '""')}"';
    }
    return safe;
  }
}
