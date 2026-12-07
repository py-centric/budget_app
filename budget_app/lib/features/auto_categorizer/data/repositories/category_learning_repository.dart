import 'package:budget_app/core/database/daos/category_learning_dao.dart';
import '../../domain/entities/category_learning_rule.dart';

class CategoryLearningRepository {
  final CategoryLearningDao _dao;
  CategoryLearningRepository(this._dao);

  Future<List<CategoryLearningRule>> getAll() async {
    final rows = await _dao.getAllRules();
    return rows.map(CategoryLearningRule.fromMap).toList();
  }

  Future<void> replaceAll(List<CategoryLearningRule> rules) =>
      _dao.replaceAllRules(rules.map((r) => r.toMap()).toList());

  Future<void> delete(String id) => _dao.deleteRule(id);
}
