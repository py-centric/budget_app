import 'package:equatable/equatable.dart';
import '../entities/dividend_payment.dart';
import '../entities/dividend_schedule.dart';

class DividendScheduleProcessResult extends Equatable {
  final List<DividendSchedule> updatedSchedules;
  final List<DividendPayment> generatedPayments;

  const DividendScheduleProcessResult({
    required this.updatedSchedules,
    required this.generatedPayments,
  });

  @override
  List<Object?> get props => [updatedSchedules, generatedPayments];
}

class ProcessDueDividendSchedules {
  const ProcessDueDividendSchedules();

  DividendScheduleProcessResult call({
    required List<DividendSchedule> schedules,
    required DateTime asOfDate,
    int maxCyclesPerSchedule = 12,
  }) {
    final cutoff = DateTime(asOfDate.year, asOfDate.month, asOfDate.day);
    final updated = <DividendSchedule>[];
    final generated = <DividendPayment>[];

    for (final schedule in schedules) {
      if (!schedule.active) {
        updated.add(schedule);
        continue;
      }

      var currentDue = DateTime(
        schedule.nextPaymentDate.year,
        schedule.nextPaymentDate.month,
        schedule.nextPaymentDate.day,
      );
      DateTime? lastLogged = schedule.lastLoggedDate;
      var cycles = 0;

      while (!currentDue.isAfter(cutoff) && cycles < maxCyclesPerSchedule) {
        generated.add(
          DividendPayment(
            id: 'div_${schedule.id}_${currentDue.toIso8601String().substring(0, 10)}',
            investmentId: schedule.investmentId,
            symbol: schedule.symbol,
            assetName: schedule.assetName,
            amountCents: schedule.amountPerDistributionCents,
            taxWithheldCents: 0,
            netAmountCents: schedule.amountPerDistributionCents,
            sharesHeld: schedule.shares,
            dividendPerShareCents: schedule.dividendPerShareCents,
            paymentDate: currentDue,
            frequency: schedule.frequency,
            reinvested: schedule.reinvested,
            accountId: schedule.accountId,
            scheduleId: schedule.id,
          ),
        );
        lastLogged = currentDue;
        cycles++;
        currentDue = _advanceDate(currentDue, schedule.frequency);
      }

      updated.add(
        schedule.copyWith(
          nextPaymentDate: currentDue,
          lastLoggedDate: lastLogged,
        ),
      );
    }

    return DividendScheduleProcessResult(
      updatedSchedules: updated,
      generatedPayments: generated,
    );
  }

  static DateTime _advanceDate(DateTime from, DividendFrequency frequency) {
    final months = switch (frequency) {
      DividendFrequency.monthly => 1,
      DividendFrequency.quarterly => 3,
      DividendFrequency.semiAnnual => 6,
      DividendFrequency.annual || DividendFrequency.special => 12,
    };
    return DateTime(from.year, from.month + months, from.day);
  }
}
