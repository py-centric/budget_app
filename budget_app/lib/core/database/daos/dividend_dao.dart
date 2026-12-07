import 'package:sqflite/sqflite.dart';
import 'base_dao.dart';

/// Data Access Object for dividend payments, dividend schedules,
/// and portfolio rebalancing asset-class targets.
class DividendDao extends BaseDao {
  DividendDao(super.getDb);

  Future<List<Map<String, dynamic>>> getAllPayments() async {
    final database = await db;
    return database.query('dividend_payments', orderBy: 'payment_date DESC');
  }

  Future<void> savePayment(Map<String, dynamic> row) async {
    final database = await db;
    await database.insert(
      'dividend_payments',
      row,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deletePayment(String id) async {
    final database = await db;
    await database.delete(
      'dividend_payments',
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<List<Map<String, dynamic>>> getAllSchedules() async {
    final database = await db;
    return database.query(
      'dividend_schedules',
      orderBy: 'next_payment_date ASC',
    );
  }

  Future<void> saveSchedule(Map<String, dynamic> row) async {
    final database = await db;
    await database.insert(
      'dividend_schedules',
      row,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteSchedule(String id) async {
    final database = await db;
    await database.delete(
      'dividend_schedules',
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<Map<String, double>> getPortfolioTargets() async {
    final database = await db;
    final rows = await database.query('portfolio_targets');
    return {
      for (final r in rows)
        r['asset_class'] as String: (r['target_pct'] as num).toDouble(),
    };
  }

  Future<void> savePortfolioTargets(Map<String, double> targets) async {
    final database = await db;
    await database.transaction((txn) async {
      await txn.delete('portfolio_targets');
      for (final entry in targets.entries) {
        await txn.insert('portfolio_targets', {
          'asset_class': entry.key,
          'target_pct': entry.value,
        }, conflictAlgorithm: ConflictAlgorithm.replace);
      }
    });
  }
}
