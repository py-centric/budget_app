import 'package:budget_app/core/database/daos/dividend_dao.dart';
import '../../domain/entities/dividend_payment.dart';
import '../../domain/entities/dividend_schedule.dart';

class DividendRepository {
  final DividendDao _dao;
  DividendRepository(this._dao);

  Future<List<DividendPayment>> getAllPayments() async {
    final rows = await _dao.getAllPayments();
    return rows.map(DividendPayment.fromMap).toList();
  }

  Future<void> savePayment(DividendPayment payment) =>
      _dao.savePayment(payment.toMap());

  Future<void> deletePayment(String id) => _dao.deletePayment(id);

  Future<List<DividendSchedule>> getAllSchedules() async {
    final rows = await _dao.getAllSchedules();
    return rows.map(DividendSchedule.fromMap).toList();
  }

  Future<void> saveSchedule(DividendSchedule schedule) =>
      _dao.saveSchedule(schedule.toMap());

  Future<void> deleteSchedule(String id) => _dao.deleteSchedule(id);

  Future<Map<String, double>> getPortfolioTargets() =>
      _dao.getPortfolioTargets();

  Future<void> savePortfolioTargets(Map<String, double> targets) =>
      _dao.savePortfolioTargets(targets);
}
