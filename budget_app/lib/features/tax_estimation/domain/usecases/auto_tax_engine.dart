import 'package:equatable/equatable.dart';
import 'package:budget_app/features/budget/domain/entities/expense_entry.dart';
import 'package:budget_app/features/budget/domain/entities/income_entry.dart';
import 'package:budget_app/features/payroll/domain/entities/employee.dart';
import 'package:budget_app/features/payroll/domain/usecases/calculate_paye_schedule.dart';
import 'package:budget_app/features/settings/domain/entities/user_settings.dart';

class VatCalculationCents extends Equatable {
  final int grossCents;
  final int netCents;
  final int vatCents;

  const VatCalculationCents({
    required this.grossCents,
    required this.netCents,
    required this.vatCents,
  });

  @override
  List<Object?> get props => [grossCents, netCents, vatCents];
}

class SarsTaxSummary extends Equatable {
  final int outputVatCents;
  final int inputVatCents;
  final int netVatPayableCents;
  final int payeCents;
  final int uifSdlCents;
  final int provisionalTaxCents;
  final int linkedCount;

  const SarsTaxSummary({
    required this.outputVatCents,
    required this.inputVatCents,
    required this.netVatPayableCents,
    required this.payeCents,
    required this.uifSdlCents,
    required this.provisionalTaxCents,
    required this.linkedCount,
  });

  @override
  List<Object?> get props => [
    outputVatCents,
    inputVatCents,
    netVatPayableCents,
    payeCents,
    uifSdlCents,
    provisionalTaxCents,
    linkedCount,
  ];
}

/// Pure deterministic Auto-Tax, VAT, Provisional Tax, and SARS PAYE engine.
class AutoTaxEngine {
  AutoTaxEngine._();

  static const String vatSuffix = '::vat';
  static const String provTaxSuffix = '::prov_tax';
  static const String payeSuffix = '::paye';
  static const String uifSdlSuffix = '::uif_sdl';
  static const String inputVatMarker = '[Input VAT]';

  static List<String> linkedExpenseIdsFor(String parentId) => [
    '$parentId$vatSuffix',
    '$parentId$provTaxSuffix',
    '$parentId$payeSuffix',
    '$parentId$uifSdlSuffix',
  ];

  static String formatBpsPct(int bps) {
    final safe = bps.clamp(0, 10000);
    final whole = safe ~/ 100;
    final frac = safe % 100;
    if (frac == 0) return '$whole%';
    final trimmed = frac.toString().padLeft(2, '0').replaceFirst(RegExp(r'0+$'), '');
    return '$whole.$trimmed%';
  }

  static VatCalculationCents calculateVatCents(
    int amountCents,
    int rateBps, {
    required bool inclusive,
  }) {
    final safeAmount = amountCents < 0 ? 0 : amountCents;
    final safeBps = rateBps.clamp(0, 5000);
    if (safeAmount == 0 || safeBps == 0) {
      return VatCalculationCents(
        grossCents: safeAmount,
        netCents: safeAmount,
        vatCents: 0,
      );
    }
    if (!inclusive) {
      final vat = (safeAmount * safeBps + 5000) ~/ 10000;
      return VatCalculationCents(
        grossCents: safeAmount + vat,
        netCents: safeAmount,
        vatCents: vat,
      );
    }
    final denom = 10000 + safeBps;
    final vat = (safeAmount * safeBps + (denom ~/ 2)) ~/ denom;
    return VatCalculationCents(
      grossCents: safeAmount,
      netCents: safeAmount - vat,
      vatCents: vat,
    );
  }

  static int calculateProvisionalTaxCents(int netIncomeCents, int reserveBps) {
    final safeNet = netIncomeCents < 0 ? 0 : netIncomeCents;
    final safeBps = reserveBps.clamp(0, 5000);
    if (safeNet == 0 || safeBps == 0) return 0;
    return (safeNet * safeBps + 5000) ~/ 10000;
  }

  static List<ExpenseEntry> buildLinkedIncomeTaxExpenses({
    required IncomeEntry income,
    required AutoTaxSettings settings,
    required bool isVatApplicable,
    required String taxCategoryId,
  }) {
    final result = <ExpenseEntry>[];
    final amountCents = (income.amount * 100).round();
    var netCents = amountCents;
    final baseDesc = (income.description == null || income.description!.trim().isEmpty)
        ? 'Income'
        : income.description!.trim();

    if (isVatApplicable && settings.autoVatEnabled && settings.vatRateBps > 0) {
      final vat = calculateVatCents(
        amountCents,
        settings.vatRateBps,
        inclusive: settings.vatInclusive,
      );
      netCents = vat.netCents;
      if (vat.vatCents > 0) {
        result.add(
          ExpenseEntry(
            id: '${income.id}$vatSuffix',
            budgetId: income.budgetId,
            amount: vat.vatCents / 100.0,
            categoryId: taxCategoryId,
            description: 'VAT (${formatBpsPct(settings.vatRateBps)}) - $baseDesc',
            date: income.date,
            periodMonth: income.periodMonth ?? income.date.month,
            periodYear: income.periodYear ?? income.date.year,
            accountId: income.accountId,
            isPotential: income.isPotential,
          ),
        );
      }
    }

    if (settings.incomeTaxReserveBps > 0) {
      final reserveCents = calculateProvisionalTaxCents(
        netCents,
        settings.incomeTaxReserveBps,
      );
      if (reserveCents > 0) {
        result.add(
          ExpenseEntry(
            id: '${income.id}$provTaxSuffix',
            budgetId: income.budgetId,
            amount: reserveCents / 100.0,
            categoryId: taxCategoryId,
            description:
                'Tax Reserve (${formatBpsPct(settings.incomeTaxReserveBps)}) - $baseDesc',
            date: income.date,
            periodMonth: income.periodMonth ?? income.date.month,
            periodYear: income.periodYear ?? income.date.year,
            accountId: income.accountId,
            isPotential: income.isPotential,
          ),
        );
      }
    }

    return result;
  }

  static ({PayeCalculationResult paye, List<ExpenseEntry> linkedExpenses})
      buildLinkedSalaryPayeExpenses({
    required ExpenseEntry salaryExpense,
    required AutoTaxSettings settings,
    required int preTaxPensionCents,
    required String taxCategoryId,
  }) {
    final grossCents = (salaryExpense.amount * 100).round();
    final rawPaye = const CalculatePayeSchedule()(
      monthlyGrossTaxableCents: grossCents,
      preTaxPensionCents: preTaxPensionCents,
      schedule: PayrollTaxSchedule.zaSars,
    );
    final adjustedEmployerLevies = settings.includeEmployerSdl
        ? rawPaye.monthlyEmployerLeviesCents
        : rawPaye.monthlyEmployeeSocialCents;
    final paye = PayeCalculationResult(
      monthlyIncomeTaxCents: rawPaye.monthlyIncomeTaxCents,
      monthlyEmployeeSocialCents: rawPaye.monthlyEmployeeSocialCents,
      monthlyEmployerLeviesCents: adjustedEmployerLevies,
      effectiveTaxRatePct: rawPaye.effectiveTaxRatePct,
    );

    final linked = <ExpenseEntry>[];
    final baseDesc = (salaryExpense.description == null ||
            salaryExpense.description!.trim().isEmpty)
        ? 'Salary'
        : salaryExpense.description!.trim();

    if (paye.monthlyIncomeTaxCents > 0) {
      linked.add(
        ExpenseEntry(
          id: '${salaryExpense.id}$payeSuffix',
          budgetId: salaryExpense.budgetId,
          amount: paye.monthlyIncomeTaxCents / 100.0,
          categoryId: taxCategoryId,
          description: 'PAYE - $baseDesc',
          date: salaryExpense.date,
          periodMonth: salaryExpense.periodMonth ?? salaryExpense.date.month,
          periodYear: salaryExpense.periodYear ?? salaryExpense.date.year,
          accountId: salaryExpense.accountId,
          isPotential: salaryExpense.isPotential,
        ),
      );
    }

    final uifSdlTotal =
        paye.monthlyEmployeeSocialCents + paye.monthlyEmployerLeviesCents;
    if (uifSdlTotal > 0) {
      final label = settings.includeEmployerSdl ? 'UIF + SDL' : 'UIF';
      linked.add(
        ExpenseEntry(
          id: '${salaryExpense.id}$uifSdlSuffix',
          budgetId: salaryExpense.budgetId,
          amount: uifSdlTotal / 100.0,
          categoryId: taxCategoryId,
          description: '$label - $baseDesc',
          date: salaryExpense.date,
          periodMonth: salaryExpense.periodMonth ?? salaryExpense.date.month,
          periodYear: salaryExpense.periodYear ?? salaryExpense.date.year,
          accountId: salaryExpense.accountId,
          isPotential: salaryExpense.isPotential,
        ),
      );
    }

    return (paye: paye, linkedExpenses: linked);
  }

  static SarsTaxSummary computeMonthlySarsSummary({
    required List<ExpenseEntry> expenses,
    required int vatRateBps,
    required bool vatInclusive,
  }) {
    var outputVatCents = 0;
    var inputVatCents = 0;
    var payeCents = 0;
    var uifSdlCents = 0;
    var provisionalTaxCents = 0;
    var linkedCount = 0;

    for (final exp in expenses) {
      final cents = (exp.amount * 100).round();
      if (exp.id.endsWith(vatSuffix)) {
        outputVatCents += cents;
        linkedCount += 1;
      } else if (exp.id.endsWith(provTaxSuffix)) {
        provisionalTaxCents += cents;
        linkedCount += 1;
      } else if (exp.id.endsWith(payeSuffix)) {
        payeCents += cents;
        linkedCount += 1;
      } else if (exp.id.endsWith(uifSdlSuffix)) {
        uifSdlCents += cents;
        linkedCount += 1;
      } else if ((exp.description ?? '').contains(inputVatMarker)) {
        inputVatCents += calculateVatCents(
          cents,
          vatRateBps,
          inclusive: vatInclusive,
        ).vatCents;
      }
    }

    return SarsTaxSummary(
      outputVatCents: outputVatCents,
      inputVatCents: inputVatCents,
      netVatPayableCents: outputVatCents - inputVatCents,
      payeCents: payeCents,
      uifSdlCents: uifSdlCents,
      provisionalTaxCents: provisionalTaxCents,
      linkedCount: linkedCount,
    );
  }
}
