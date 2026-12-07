import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../data/repositories/milestone_repository.dart';
import '../../domain/entities/budget_milestone.dart';

class MilestoneState extends Equatable {
  final List<BudgetMilestone> milestones;
  final bool loading;
  final String? error;

  const MilestoneState({
    this.milestones = const [],
    this.loading = false,
    this.error,
  });

  MilestoneState copyWith({
    List<BudgetMilestone>? milestones,
    bool? loading,
    String? error,
  }) {
    return MilestoneState(
      milestones: milestones ?? this.milestones,
      loading: loading ?? this.loading,
      error: error,
    );
  }

  @override
  List<Object?> get props => [milestones, loading, error];
}

class MilestoneCubit extends Cubit<MilestoneState> {
  final MilestoneRepository _repository;

  MilestoneCubit(this._repository) : super(const MilestoneState());

  Future<void> loadAll() async {
    emit(state.copyWith(loading: true));
    try {
      final items = await _repository.getAll();
      emit(MilestoneState(milestones: items, loading: false));
    } catch (e) {
      emit(state.copyWith(loading: false, error: e.toString()));
    }
  }

  Future<void> save(BudgetMilestone milestone) async {
    await _repository.save(milestone);
    await loadAll();
  }

  Future<void> toggleCompleted(BudgetMilestone milestone) async {
    final nowCompleted = !milestone.completed;
    await _repository.save(
      milestone.copyWith(
        completed: nowCompleted,
        completedAt: nowCompleted ? DateTime.now() : null,
      ),
    );
    await loadAll();
  }

  Future<void> delete(String id) async {
    await _repository.delete(id);
    await loadAll();
  }
}
