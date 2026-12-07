import 'package:sqflite/sqflite.dart';
import 'base_dao.dart';

/// Data Access Object for employees, payroll runs, and payslips.
class PayrollDao extends BaseDao {
  PayrollDao(super.getDb);

  Future<List<Map<String, dynamic>>> getAllEmployees() async {
    final database = await db;
    return database.query('employees', orderBy: 'full_name ASC');
  }

  Future<void> saveEmployee(Map<String, dynamic> employee) async {
    final database = await db;
    await database.insert(
      'employees',
      employee,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteEmployee(String id) async {
    final database = await db;
    await database.delete('employees', where: 'id = ?', whereArgs: [id]);
  }

  Future<List<Map<String, dynamic>>> getAllPayrollRuns() async {
    final database = await db;
    return database.query('payroll_runs', orderBy: 'pay_date DESC');
  }

  Future<void> savePayrollRun(
    Map<String, dynamic> run,
    List<Map<String, dynamic>> payslipRows,
  ) async {
    final database = await db;
    await database.transaction((txn) async {
      await txn.insert(
        'payroll_runs',
        run,
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
      await txn.delete(
        'payslips',
        where: 'payroll_run_id = ?',
        whereArgs: [run['id']],
      );
      for (final slip in payslipRows) {
        await txn.insert(
          'payslips',
          slip,
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
      }
    });
  }

  Future<void> deletePayrollRun(String runId) async {
    final database = await db;
    await database.delete('payroll_runs', where: 'id = ?', whereArgs: [runId]);
  }

  Future<List<Map<String, dynamic>>> getPayslipsForRun(String runId) async {
    final database = await db;
    return database.query(
      'payslips',
      where: 'payroll_run_id = ?',
      whereArgs: [runId],
      orderBy: 'payslip_number ASC',
    );
  }

  Future<List<Map<String, dynamic>>> getAllPayslips() async {
    final database = await db;
    return database.query('payslips', orderBy: 'pay_date DESC');
  }
}
