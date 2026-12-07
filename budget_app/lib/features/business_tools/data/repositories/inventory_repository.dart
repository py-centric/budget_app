import 'package:budget_app/core/database/daos/inventory_dao.dart';
import 'package:budget_app/core/database/daos/invoice_automation_dao.dart';
import '../../domain/entities/inventory_item.dart';
import '../../domain/entities/recurring_invoice_schedule.dart';

class InventoryRepository {
  final InventoryDao _inventoryDao;
  final InvoiceAutomationDao _automationDao;

  InventoryRepository(this._inventoryDao, this._automationDao);

  Future<List<InventoryItem>> getAllItems() async {
    final rows = await _inventoryDao.getAllItems();
    return rows.map(InventoryItem.fromMap).toList();
  }

  Future<void> saveItem(InventoryItem item) =>
      _inventoryDao.saveItem(item.toMap());

  Future<void> deleteItem(String id) => _inventoryDao.deleteItem(id);

  Future<int> applyBulkTaxRate(List<String> itemIds, double taxRate) =>
      _inventoryDao.updateTaxRateForItems(itemIds, taxRate);

  Future<List<RecurringInvoiceSchedule>> getAllSchedules() async {
    final rows = await _automationDao.getAllSchedules();
    return rows.map(RecurringInvoiceSchedule.fromMap).toList();
  }

  Future<void> saveSchedule(RecurringInvoiceSchedule schedule) =>
      _automationDao.saveSchedule(schedule.toMap());

  Future<void> deleteSchedule(String id) => _automationDao.deleteSchedule(id);
}
