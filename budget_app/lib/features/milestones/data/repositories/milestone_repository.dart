import 'package:budget_app/core/database/daos/milestone_dao.dart';
import '../../domain/entities/budget_milestone.dart';

class MilestoneRepository {
  final MilestoneDao _dao;
  MilestoneRepository(this._dao);

  Future<List<BudgetMilestone>> getAll() async {
    final rows = await _dao.getAllMilestones();
    return rows.map(BudgetMilestone.fromMap).toList();
  }

  Future<List<BudgetMilestone>> getByBudget(String budgetId) async {
    final rows = await _dao.getMilestonesByBudget(budgetId);
    return rows.map(BudgetMilestone.fromMap).toList();
  }

  Future<void> save(BudgetMilestone milestone) =>
      _dao.saveMilestone(milestone.toMap());

  Future<void> delete(String id) => _dao.deleteMilestone(id);
}
