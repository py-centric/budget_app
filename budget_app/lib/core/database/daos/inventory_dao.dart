import 'package:sqflite/sqflite.dart';
import 'base_dao.dart';

/// Data Access Object for reusable business inventory and service items.
class InventoryDao extends BaseDao {
  InventoryDao(super.getDb);

  Future<List<Map<String, dynamic>>> getAllItems() async {
    final database = await db;
    return database.query('inventory_items', orderBy: 'name ASC');
  }

  Future<List<Map<String, dynamic>>> getActiveItems() async {
    final database = await db;
    return database.query(
      'inventory_items',
      where: 'active = 1',
      orderBy: 'name ASC',
    );
  }

  Future<void> saveItem(Map<String, dynamic> item) async {
    final database = await db;
    await database.insert(
      'inventory_items',
      item,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteItem(String id) async {
    final database = await db;
    await database.delete('inventory_items', where: 'id = ?', whereArgs: [id]);
  }

  Future<int> updateTaxRateForItems(
    List<String> itemIds,
    double taxRate,
  ) async {
    if (itemIds.isEmpty) return 0;
    final database = await db;
    final placeholders = List.filled(itemIds.length, '?').join(',');
    return database.rawUpdate(
      'UPDATE inventory_items SET default_tax_rate = ? WHERE id IN ($placeholders)',
      [taxRate, ...itemIds],
    );
  }
}
