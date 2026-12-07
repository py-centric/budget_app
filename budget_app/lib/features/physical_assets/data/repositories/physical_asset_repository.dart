import 'package:budget_app/core/database/daos/physical_asset_dao.dart';
import '../../domain/entities/physical_asset.dart';

class PhysicalAssetRepository {
  final PhysicalAssetDao _dao;
  PhysicalAssetRepository(this._dao);

  Future<List<PhysicalAsset>> getAll() async {
    final assetRows = await _dao.getAllAssets();
    final allRecordRows = await _dao.getAllDepreciationRecords();
    final recordsByAsset = <String, List<DepreciationRecord>>{};
    for (final row in allRecordRows) {
      final rec = DepreciationRecord.fromMap(row);
      recordsByAsset.putIfAbsent(rec.assetId, () => []).add(rec);
    }
    return assetRows
        .map(
          (row) => PhysicalAsset.fromMap(
            row,
            records: recordsByAsset[row['id'] as String] ?? const [],
          ),
        )
        .toList();
  }

  Future<void> saveAsset(PhysicalAsset asset) => _dao.saveAsset(asset.toMap());

  Future<void> deleteAsset(String id) => _dao.deleteAsset(id);

  Future<void> saveDepreciationRecord(DepreciationRecord record) =>
      _dao.saveDepreciationRecord(record.toMap());
}
