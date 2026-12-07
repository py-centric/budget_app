import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../data/repositories/recurring_bill_repository.dart';
import '../../domain/entities/recurring_bill.dart';
import '../../domain/usecases/process_due_recurring_bills.dart';

class RecurringBillState extends Equatable {
  final List<RecurringBill> bills;
  final int annualizedBurnCents;
  final int lastGeneratedCount;
  final bool loading;
  final String? error;

  const RecurringBillState({
    this.bills = const [],
    this.annualizedBurnCents = 0,
    this.lastGeneratedCount = 0,
    this.loading = false,
    this.error,
  });

  @override
  List<Object?> get props => [
    bills,
    annualizedBurnCents,
    lastGeneratedCount,
    loading,
    error,
  ];
}

class RecurringBillCubit extends Cubit<RecurringBillState> {
  final RecurringBillRepository _repository;
  final ProcessDueRecurringBills _processor;

  RecurringBillCubit(
    this._repository, {
    ProcessDueRecurringBills processor = const ProcessDueRecurringBills(),
  }) : _processor = processor,
       super(const RecurringBillState());

  Future<void> loadAll() async {
    emit(
      RecurringBillState(
        bills: state.bills,
        annualizedBurnCents: state.annualizedBurnCents,
        loading: true,
      ),
    );
    try {
      final bills = await _repository.getAll();
      emit(
        RecurringBillState(
          bills: bills,
          annualizedBurnCents: _processor.annualizedCostCents(bills),
          loading: false,
        ),
      );
    } catch (e) {
      emit(RecurringBillState(bills: state.bills, error: e.toString()));
    }
  }

  Future<void> save(RecurringBill bill) async {
    await _repository.save(bill);
    await loadAll();
  }

  Future<void> delete(String id) async {
    await _repository.delete(id);
    await loadAll();
  }

  Future<List<GeneratedBillLedgerEntry>> processDueBills({
    DateTime? asOfDate,
  }) async {
    final bills = await _repository.getAll();
    final result = _processor.call(
      bills: bills,
      asOfDate: asOfDate ?? DateTime.now(),
    );
    for (final updated in result.updatedBills) {
      await _repository.save(updated);
    }
    emit(
      RecurringBillState(
        bills: result.updatedBills,
        annualizedBurnCents: _processor.annualizedCostCents(
          result.updatedBills,
        ),
        lastGeneratedCount: result.generatedEntries.length,
        loading: false,
      ),
    );
    return result.generatedEntries;
  }
}
