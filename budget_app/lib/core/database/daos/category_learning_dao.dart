import 'package:sqflite/sqflite.dart';
import 'base_dao.dart';

/// Data Access Object for offline rule-based auto-categorization learning rules.
class CategoryLearningDao extends BaseDao {
  CategoryLearningDao(super.getDb);

  Future<List<Map<String, dynamic>>> getAllRules() async {
    final database = await db;
    return database.query(
      'category_learning_rules',
      orderBy: 'weight DESC, hit_count DESC',
    );
  }

  Future<List<Map<String, dynamic>>> getRulesByType(String type) async {
    final database = await db;
    return database.query(
      'category_learning_rules',
      where: 'type = ?',
      whereArgs: [type],
      orderBy: 'weight DESC, hit_count DESC',
    );
  }

  Future<void> saveRule(Map<String, dynamic> rule) async {
    final database = await db;
    await database.insert(
      'category_learning_rules',
      rule,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> replaceAllRules(List<Map<String, dynamic>> rules) async {
    final database = await db;
    await database.transaction((txn) async {
      await txn.delete('category_learning_rules');
      for (final rule in rules) {
        await txn.insert(
          'category_learning_rules',
          rule,
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
      }
    });
  }

  Future<void> deleteRule(String id) async {
    final database = await db;
    await database.delete(
      'category_learning_rules',
      where: 'id = ?',
      whereArgs: [id],
    );
  }
}
