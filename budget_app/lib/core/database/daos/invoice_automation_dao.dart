import 'package:sqflite/sqflite.dart';
import 'base_dao.dart';

/// Data Access Object for recurring invoice schedules and invoice templates.
class InvoiceAutomationDao extends BaseDao {
  InvoiceAutomationDao(super.getDb);

  Future<List<Map<String, dynamic>>> getAllSchedules() async {
    final database = await db;
    return database.query(
      'recurring_invoice_schedules',
      orderBy: 'next_issue_date ASC',
    );
  }

  Future<void> saveSchedule(Map<String, dynamic> schedule) async {
    final database = await db;
    await database.insert(
      'recurring_invoice_schedules',
      schedule,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteSchedule(String id) async {
    final database = await db;
    await database.delete(
      'recurring_invoice_schedules',
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<List<Map<String, dynamic>>> getAllTemplates() async {
    final database = await db;
    return database.query('invoice_templates', orderBy: 'name ASC');
  }

  Future<void> saveTemplate(Map<String, dynamic> template) async {
    final database = await db;
    await database.insert(
      'invoice_templates',
      template,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteTemplate(String id) async {
    final database = await db;
    await database.delete(
      'invoice_templates',
      where: 'id = ?',
      whereArgs: [id],
    );
  }
}
