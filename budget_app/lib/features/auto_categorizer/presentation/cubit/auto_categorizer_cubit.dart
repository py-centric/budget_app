import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../data/repositories/category_learning_repository.dart';
import '../../domain/entities/category_learning_rule.dart';
import '../../domain/usecases/predict_transaction_category.dart';
import '../../domain/usecases/record_manual_categorization.dart';

class AutoCategorizerState extends Equatable {
  final List<CategoryLearningRule> rules;
  final bool loading;

  const AutoCategorizerState({this.rules = const [], this.loading = false});

  @override
  List<Object?> get props => [rules, loading];
}

class AutoCategorizerCubit extends Cubit<AutoCategorizerState> {
  final CategoryLearningRepository _repository;
  final RecordManualCategorization _recorder;
  final PredictTransactionCategory _predictor;

  AutoCategorizerCubit(
    this._repository, {
    RecordManualCategorization recorder = const RecordManualCategorization(),
    PredictTransactionCategory predictor = const PredictTransactionCategory(),
  }) : _recorder = recorder,
       _predictor = predictor,
       super(const AutoCategorizerState());

  Future<void> loadRules() async {
    emit(AutoCategorizerState(rules: state.rules, loading: true));
    final rules = await _repository.getAll();
    emit(AutoCategorizerState(rules: rules, loading: false));
  }

  CategoryPrediction? suggest({
    String? vendor,
    required String description,
    required String type,
  }) {
    return _predictor.call(
      vendor: vendor,
      description: description,
      type: type,
      rules: state.rules,
    );
  }

  Future<void> recordSelection({
    String? vendor,
    required String description,
    required String categoryId,
    required String type,
    String? previousCategoryId,
  }) async {
    final updated = _recorder.call(
      existingRules: state.rules,
      vendor: vendor,
      description: description,
      categoryId: categoryId,
      type: type,
      previousCategoryId: previousCategoryId,
    );
    await _repository.replaceAll(updated);
    emit(AutoCategorizerState(rules: updated, loading: false));
  }

  Future<void> deleteRule(String id) async {
    await _repository.delete(id);
    await loadRules();
  }
}
