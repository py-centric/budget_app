import 'package:budget_app/core/database/daos/milestone_dao.dart';

class BudgetAlertsRepository {
  final MilestoneDao _dao;
  BudgetAlertsRepository(this._dao);

  Future<Set<String>> getAcknowledgedKeys() => _dao.getAcknowledgedAlertKeys();

  Future<void> acknowledge(String alertKey) => _dao.acknowledgeAlert(alertKey);

  Future<void> clearAcknowledgement(String alertKey) =>
      _dao.clearAcknowledgedAlert(alertKey);
}
