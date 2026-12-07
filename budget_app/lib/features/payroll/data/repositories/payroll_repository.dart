import 'package:budget_app/core/database/daos/payroll_dao.dart';
import '../../domain/entities/employee.dart';

class PayrollRepository {
  final PayrollDao _dao;
  PayrollRepository(this._dao);

  Future<List<Employee>> getAllEmployees() async {
    final rows = await _dao.getAllEmployees();
    return rows.map(Employee.fromMap).toList();
  }

  Future<void> saveEmployee(Employee employee) =>
      _dao.saveEmployee(employee.toMap());

  Future<void> deleteEmployee(String id) => _dao.deleteEmployee(id);

  Future<List<Map<String, dynamic>>> getAllPayrollRunRows() =>
      _dao.getAllPayrollRuns();

  Future<void> savePayrollRunRaw(
    Map<String, dynamic> run,
    List<Map<String, dynamic>> payslips,
  ) => _dao.savePayrollRun(run, payslips);
}
