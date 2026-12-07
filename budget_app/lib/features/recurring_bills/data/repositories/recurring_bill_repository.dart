import 'package:budget_app/core/database/daos/recurring_bill_dao.dart';
import '../../domain/entities/recurring_bill.dart';

class RecurringBillRepository {
  final RecurringBillDao _dao;
  RecurringBillRepository(this._dao);

  Future<List<RecurringBill>> getAll() async {
    final rows = await _dao.getAllBills();
    return rows.map(RecurringBill.fromMap).toList();
  }

  Future<void> save(RecurringBill bill) => _dao.saveBill(bill.toMap());

  Future<void> delete(String id) => _dao.deleteBill(id);
}
