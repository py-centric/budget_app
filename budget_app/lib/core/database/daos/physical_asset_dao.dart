import 'package:sqflite/sqflite.dart';
import 'base_dao.dart';

/// Data Access Object for physical assets and annual depreciation records.
class PhysicalAssetDao extends BaseDao {
  PhysicalAssetDao(super.getDb);

  Future<List<Map<String, dynamic>>> getAllAssets() async {
    final database = await db;
    return database.query('physical_assets', orderBy: 'purchase_date DESC');
  }

  Future<void> saveAsset(Map<String, dynamic> asset) async {
    final database = await db;
    await database.insert(
      'physical_assets',
      asset,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteAsset(String id) async {
    final database = await db;
    await database.delete('physical_assets', where: 'id = ?', whereArgs: [id]);
  }

  Future<List<Map<String, dynamic>>> getDepreciationRecords(
    String assetId,
  ) async {
    final database = await db;
    return database.query(
      'depreciation_records',
      where: 'asset_id = ?',
      whereArgs: [assetId],
      orderBy: 'fiscal_year ASC',
    );
  }

  Future<List<Map<String, dynamic>>> getAllDepreciationRecords() async {
    final database = await db;
    return database.query('depreciation_records', orderBy: 'fiscal_year ASC');
  }

  Future<void> saveDepreciationRecord(Map<String, dynamic> record) async {
    final database = await db;
    await database.insert(
      'depreciation_records',
      record,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteDepreciationRecord(String id) async {
    final database = await db;
    await database.delete(
      'depreciation_records',
      where: 'id = ?',
      whereArgs: [id],
    );
  }
}
