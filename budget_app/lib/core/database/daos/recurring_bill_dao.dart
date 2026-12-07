import 'package:sqflite/sqflite.dart';
import 'base_dao.dart';

/// Data Access Object for recurring bills and subscription trackers.
class RecurringBillDao extends BaseDao {
  RecurringBillDao(super.getDb);

  Future<List<Map<String, dynamic>>> getAllBills() async {
    final database = await db;
    return database.query('recurring_bills', orderBy: 'next_due_date ASC');
  }

  Future<List<Map<String, dynamic>>> getActiveBills() async {
    final database = await db;
    return database.query(
      'recurring_bills',
      where: 'active = 1',
      orderBy: 'next_due_date ASC',
    );
  }

  Future<Map<String, dynamic>?> getBillById(String id) async {
    final database = await db;
    final rows = await database.query(
      'recurring_bills',
      where: 'id = ?',
      whereArgs: [id],
    );
    return rows.isEmpty ? null : rows.first;
  }

  Future<void> saveBill(Map<String, dynamic> bill) async {
    final database = await db;
    await database.insert(
      'recurring_bills',
      bill,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteBill(String id) async {
    final database = await db;
    await database.delete('recurring_bills', where: 'id = ?', whereArgs: [id]);
  }
}
