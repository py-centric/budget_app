import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../data/repositories/dividend_repository.dart';
import '../../domain/entities/dividend_payment.dart';
import '../../domain/entities/dividend_schedule.dart';
import '../../domain/usecases/calculate_dividend_analytics.dart';
import '../../domain/usecases/process_due_dividend_schedules.dart';

class DividendState extends Equatable {
  final List<DividendPayment> payments;
  final List<DividendSchedule> schedules;
  final DividendPortfolioSummary summary;
  final bool loading;

  const DividendState({
    this.payments = const [],
    this.schedules = const [],
    this.summary = const DividendPortfolioSummary(
      trailing12MonthGrossCents: 0,
      trailing12MonthNetCents: 0,
      totalTaxWithheldCents: 0,
      reinvestedCents: 0,
      cashPaidCents: 0,
      projectedAnnualFromSchedulesCents: 0,
      portfolioYieldPct: 0,
      yieldOnCostPct: 0,
    ),
    this.loading = false,
  });

  @override
  List<Object?> get props => [payments, schedules, summary, loading];
}

class DividendCubit extends Cubit<DividendState> {
  final DividendRepository _repository;
  final CalculateDividendAnalytics _analytics;
  final ProcessDueDividendSchedules _processor;

  DividendCubit(
    this._repository, {
    CalculateDividendAnalytics analytics = const CalculateDividendAnalytics(),
    ProcessDueDividendSchedules processor = const ProcessDueDividendSchedules(),
  }) : _analytics = analytics,
       _processor = processor,
       super(const DividendState());

  Future<void> loadAll({
    int portfolioMarketValueCents = 0,
    int portfolioCostBasisCents = 0,
  }) async {
    emit(
      DividendState(
        payments: state.payments,
        schedules: state.schedules,
        summary: state.summary,
        loading: true,
      ),
    );
    final payments = await _repository.getAllPayments();
    final schedules = await _repository.getAllSchedules();
    final summary = _analytics.call(
      payments: payments,
      schedules: schedules,
      portfolioMarketValueCents: portfolioMarketValueCents,
      portfolioCostBasisCents: portfolioCostBasisCents,
    );
    emit(
      DividendState(
        payments: payments,
        schedules: schedules,
        summary: summary,
        loading: false,
      ),
    );
  }

  Future<void> savePayment(DividendPayment payment) async {
    await _repository.savePayment(payment);
    await loadAll();
  }

  Future<void> deletePayment(String id) async {
    await _repository.deletePayment(id);
    await loadAll();
  }

  Future<void> saveSchedule(DividendSchedule schedule) async {
    await _repository.saveSchedule(schedule);
    await loadAll();
  }

  Future<int> processDueSchedules({DateTime? asOfDate}) async {
    final schedules = await _repository.getAllSchedules();
    final result = _processor.call(
      schedules: schedules,
      asOfDate: asOfDate ?? DateTime.now(),
    );
    for (final s in result.updatedSchedules) {
      await _repository.saveSchedule(s);
    }
    for (final p in result.generatedPayments) {
      await _repository.savePayment(p);
    }
    await loadAll();
    return result.generatedPayments.length;
  }
}
