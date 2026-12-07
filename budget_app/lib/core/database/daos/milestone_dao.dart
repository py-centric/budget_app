import 'package:sqflite/sqflite.dart';
import 'base_dao.dart';

/// Data Access Object for budget milestones and alert acknowledgements.
class MilestoneDao extends BaseDao {
  MilestoneDao(super.getDb);

  Future<List<Map<String, dynamic>>> getAllMilestones() async {
    final database = await db;
    return database.query('budget_milestones', orderBy: 'target_date ASC');
  }

  Future<List<Map<String, dynamic>>> getMilestonesByBudget(
    String budgetId,
  ) async {
    final database = await db;
    return database.query(
      'budget_milestones',
      where: 'budget_id = ?',
      whereArgs: [budgetId],
      orderBy: 'target_date ASC',
    );
  }

  Future<void> saveMilestone(Map<String, dynamic> row) async {
    final database = await db;
    await database.insert(
      'budget_milestones',
      row,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteMilestone(String id) async {
    final database = await db;
    await database.delete(
      'budget_milestones',
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<Set<String>> getAcknowledgedAlertKeys() async {
    final database = await db;
    final rows = await database.query('budget_alert_acknowledgements');
    return rows.map((r) => r['alert_key'] as String).toSet();
  }

  Future<void> acknowledgeAlert(String alertKey) async {
    final database = await db;
    await database.insert('budget_alert_acknowledgements', {
      'alert_key': alertKey,
      'acknowledged_at': DateTime.now().toIso8601String(),
    }, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  Future<void> clearAcknowledgedAlert(String alertKey) async {
    final database = await db;
    await database.delete(
      'budget_alert_acknowledgements',
      where: 'alert_key = ?',
      whereArgs: [alertKey],
    );
  }
}
