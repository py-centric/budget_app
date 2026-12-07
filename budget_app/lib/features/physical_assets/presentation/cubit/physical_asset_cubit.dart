import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../data/repositories/physical_asset_repository.dart';
import '../../domain/entities/physical_asset.dart';
import '../../domain/usecases/calculate_depreciation_schedule.dart';

class PhysicalAssetState extends Equatable {
  final List<EvaluatedPhysicalAsset> assets;
  final int totalBookValueCents;
  final int totalAnnualDepreciationCents;
  final bool loading;

  const PhysicalAssetState({
    this.assets = const [],
    this.totalBookValueCents = 0,
    this.totalAnnualDepreciationCents = 0,
    this.loading = false,
  });

  @override
  List<Object?> get props => [
    assets,
    totalBookValueCents,
    totalAnnualDepreciationCents,
    loading,
  ];
}

class PhysicalAssetCubit extends Cubit<PhysicalAssetState> {
  final PhysicalAssetRepository _repository;
  final CalculateDepreciationSchedule _calculator;

  PhysicalAssetCubit(
    this._repository, {
    CalculateDepreciationSchedule calculator =
        const CalculateDepreciationSchedule(),
  }) : _calculator = calculator,
       super(const PhysicalAssetState());

  Future<void> loadAll() async {
    emit(PhysicalAssetState(assets: state.assets, loading: true));
    final raw = await _repository.getAll();
    final evaluated = raw.map(_calculator.call).toList();
    final totalBook = evaluated.fold<int>(
      0,
      (s, a) => s + a.currentBookValueCents,
    );
    final totalAnnual = evaluated.fold<int>(
      0,
      (s, a) => s + a.currentYearAnnualDepreciationCents,
    );
    emit(
      PhysicalAssetState(
        assets: evaluated,
        totalBookValueCents: totalBook,
        totalAnnualDepreciationCents: totalAnnual,
        loading: false,
      ),
    );
  }

  Future<void> saveAsset(PhysicalAsset asset) async {
    await _repository.saveAsset(asset);
    await loadAll();
  }

  Future<void> recordDepreciation(DepreciationRecord record) async {
    await _repository.saveDepreciationRecord(record);
    await loadAll();
  }

  Future<void> deleteAsset(String id) async {
    await _repository.deleteAsset(id);
    await loadAll();
  }
}
