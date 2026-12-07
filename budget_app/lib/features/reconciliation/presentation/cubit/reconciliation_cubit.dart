import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/utils/money_units.dart';
import 'package:budget_app/features/budget/domain/usecases/calculate_summary.dart';
import '../../domain/entities/reconciliation_entry.dart';
import '../../domain/receipt_shoebox_analyzer.dart';
import '../../domain/usecases/export_reconciliation_audit_pack.dart';

class ReconciliationState extends Equatable {
  final List<ReconciliationEntry> entries;
  final List<ReceiptLineItem> receipts;
  final ReceiptShoeboxSummary shoeboxSummary;
  final int outlierThresholdCents;
  final String? selectedReceiptId;
  final Set<String> resolvedDuplicateIds;
  final Set<String> excludedReceiptIds;
  final ReconciliationAuditExport? lastExport;
  final bool exporting;

  const ReconciliationState({
    this.entries = const [],
    this.receipts = const [],
    this.shoeboxSummary = const ReceiptShoeboxSummary(
      totalReceipts: 0,
      duplicateCount: 0,
      uniqueSpendCents: 0,
      uniqueTaxCents: 0,
      categoryTotalsCents: {},
      analyzed: [],
    ),
    this.outlierThresholdCents = 500000,
    this.selectedReceiptId,
    this.resolvedDuplicateIds = const {},
    this.excludedReceiptIds = const {},
    this.lastExport,
    this.exporting = false,
  });

  AnalyzedReceipt? get selectedProofReceipt {
    if (shoeboxSummary.analyzed.isEmpty) return null;
    if (selectedReceiptId != null) {
      for (final item in shoeboxSummary.analyzed) {
        if (item.item.id == selectedReceiptId) return item;
      }
    }
    return shoeboxSummary.analyzed.first;
  }

  ReconciliationState copyWith({
    List<ReconciliationEntry>? entries,
    List<ReceiptLineItem>? receipts,
    ReceiptShoeboxSummary? shoeboxSummary,
    int? outlierThresholdCents,
    String? selectedReceiptId,
    bool clearSelectedReceipt = false,
    Set<String>? resolvedDuplicateIds,
    Set<String>? excludedReceiptIds,
    ReconciliationAuditExport? lastExport,
    bool? exporting,
  }) {
    return ReconciliationState(
      entries: entries ?? this.entries,
      receipts: receipts ?? this.receipts,
      shoeboxSummary: shoeboxSummary ?? this.shoeboxSummary,
      outlierThresholdCents:
          outlierThresholdCents ?? this.outlierThresholdCents,
      selectedReceiptId: clearSelectedReceipt
          ? null
          : (selectedReceiptId ?? this.selectedReceiptId),
      resolvedDuplicateIds:
          resolvedDuplicateIds ?? this.resolvedDuplicateIds,
      excludedReceiptIds: excludedReceiptIds ?? this.excludedReceiptIds,
      lastExport: lastExport ?? this.lastExport,
      exporting: exporting ?? this.exporting,
    );
  }

  @override
  List<Object?> get props => [
    entries,
    receipts,
    shoeboxSummary,
    outlierThresholdCents,
    selectedReceiptId,
    resolvedDuplicateIds,
    excludedReceiptIds,
    lastExport,
    exporting,
  ];
}

class ReconciliationCubit extends Cubit<ReconciliationState> {
  final ExportReconciliationAuditPack _exporter;
  final Map<String, ReconciliationStatus> _statuses = {};
  final Map<String, int> _bankAmountCents = {};

  ReconciliationCubit({
    ExportReconciliationAuditPack exporter =
        const ExportReconciliationAuditPack(),
  }) : _exporter = exporter,
       super(const ReconciliationState());

  void syncFromBudgetSummary(
    BudgetSummary? summary, {
    String currencyCode = 'ZAR',
    Map<String, bool> proofAttachedByTxId = const {},
  }) {
    if (summary == null) {
      emit(state.copyWith(entries: const []));
      return;
    }

    final entries = <ReconciliationEntry>[];
    for (final income in summary.incomeEntries.where((e) => !e.isPotential)) {
      final appCents = MoneyUnits.toCents(income.amount);
      entries.add(
        ReconciliationEntry(
          id: 'rec_inc_${income.id}',
          transactionId: income.id,
          transactionType: 'INCOME',
          appAmountCents: appCents,
          bankAmountCents: _bankAmountCents[income.id] ?? appCents,
          date: income.date,
          status: _statuses[income.id] ?? ReconciliationStatus.pending,
          note: income.description,
        ),
      );
    }

    final syncedReceipts = <ReceiptLineItem>[];
    final existingCustom = state.receipts
        .where((r) => !r.id.startsWith('tx_rcpt_'))
        .toList();

    for (final expense in summary.expenseEntries.where((e) => !e.isPotential)) {
      final appCents = MoneyUnits.toCents(expense.amount);
      entries.add(
        ReconciliationEntry(
          id: 'rec_exp_${expense.id}',
          transactionId: expense.id,
          transactionType: 'EXPENSE',
          appAmountCents: appCents,
          bankAmountCents: _bankAmountCents[expense.id] ?? appCents,
          date: expense.date,
          status: _statuses[expense.id] ?? ReconciliationStatus.pending,
          note: expense.description,
        ),
      );

      final receiptId = 'tx_rcpt_${expense.id}';
      final existing = state.receipts.where((r) => r.id == receiptId).firstOrNull;
      if (existing != null) {
        syncedReceipts.add(existing);
      } else {
        syncedReceipts.add(
          ReceiptLineItem(
            id: receiptId,
            isoDate: expense.date.toIso8601String().substring(0, 10),
            rawMerchant: expense.description ?? 'Expense ${expense.id}',
            category: expense.categoryName ?? expense.categoryId,
            currencyCode: currencyCode,
            amountCents: appCents.abs(),
            taxCents: (appCents.abs() * 15) ~/ 115,
            sourceType: ReceiptSourceType.bankCsvImport,
            hasProofAttachment: proofAttachedByTxId[expense.id] ?? false,
          ),
        );
      }
    }

    entries.sort((a, b) => b.date.compareTo(a.date));
    final allReceipts = [...syncedReceipts, ...existingCustom];
    _recompute(entries: entries, receipts: allReceipts);
  }

  void setEntryStatus(String transactionId, ReconciliationStatus status) {
    _statuses[transactionId] = status;
    final updated = state.entries
        .map(
          (e) =>
              e.transactionId == transactionId ? e.copyWith(status: status) : e,
        )
        .toList();
    emit(state.copyWith(entries: updated));
  }

  void updateBankAmountCents(String transactionId, int bankAmountCents) {
    _bankAmountCents[transactionId] = bankAmountCents;
    final updated = state.entries.map((e) {
      if (e.transactionId != transactionId) return e;
      final nextStatus = bankAmountCents != e.appAmountCents
          ? ReconciliationStatus.discrepancy
          : ReconciliationStatus.reconciled;
      _statuses[transactionId] = nextStatus;
      return e.copyWith(
        bankAmountCents: bankAmountCents,
        status: nextStatus,
      );
    }).toList();
    emit(state.copyWith(entries: updated));
  }

  void markAllReconciled() {
    for (final e in state.entries) {
      _statuses[e.transactionId] = ReconciliationStatus.reconciled;
    }
    final updated = state.entries
        .map((e) => e.copyWith(status: ReconciliationStatus.reconciled))
        .toList();
    emit(state.copyWith(entries: updated));
  }

  void addShoeboxReceipt(ReceiptLineItem item) {
    final next = [...state.receipts, item];
    _recompute(receipts: next, selectedReceiptId: item.id);
  }

  void selectProofReceipt(String? receiptId) {
    emit(
      state.copyWith(
        selectedReceiptId: receiptId,
        clearSelectedReceipt: receiptId == null,
      ),
    );
  }

  void updateReceiptDetails(
    String receiptId, {
    String? rawMerchant,
    String? category,
    int? amountCents,
    int? taxCents,
    bool? hasProofAttachment,
  }) {
    final updated = state.receipts.map((r) {
      if (r.id != receiptId) return r;
      return ReceiptLineItem(
        id: r.id,
        isoDate: r.isoDate,
        rawMerchant: rawMerchant ?? r.rawMerchant,
        category: category ?? r.category,
        currencyCode: r.currencyCode,
        amountCents: amountCents ?? r.amountCents,
        taxCents: taxCents ?? r.taxCents,
        sourceType: r.sourceType,
        hasProofAttachment: hasProofAttachment ?? r.hasProofAttachment,
      );
    }).toList();
    _recompute(receipts: updated, selectedReceiptId: receiptId);
  }

  void resolveDuplicate(String receiptId, {required bool keepAsSeparate}) {
    if (!keepAsSeparate) {
      final remaining = state.receipts.where((r) => r.id != receiptId).toList();
      final nextResolved = {...state.resolvedDuplicateIds, receiptId};
      _recompute(
        receipts: remaining,
        resolvedDuplicateIds: nextResolved,
        clearSelectedReceipt: state.selectedReceiptId == receiptId,
      );
      return;
    }
    final nextResolved = {...state.resolvedDuplicateIds, receiptId};
    final updated = state.receipts.map((r) {
      if (r.id != receiptId) return r;
      return ReceiptLineItem(
        id: r.id,
        isoDate: r.isoDate,
        rawMerchant: '${r.rawMerchant} [Distinct]',
        category: r.category,
        currencyCode: r.currencyCode,
        amountCents: r.amountCents,
        taxCents: r.taxCents,
        sourceType: r.sourceType,
        hasProofAttachment: r.hasProofAttachment,
      );
    }).toList();
    _recompute(
      receipts: updated,
      resolvedDuplicateIds: nextResolved,
      selectedReceiptId: receiptId,
    );
  }

  void toggleExcludeReceipt(String receiptId) {
    final next = {...state.excludedReceiptIds};
    if (next.contains(receiptId)) {
      next.remove(receiptId);
    } else {
      next.add(receiptId);
    }
    _recompute(excludedReceiptIds: next);
  }

  void setOutlierThresholdCents(int thresholdCents) {
    final safeThreshold = thresholdCents < 100 ? 100 : thresholdCents;
    _recompute(outlierThresholdCents: safeThreshold);
  }

  Future<ReconciliationAuditExport> exportAuditPack({
    required String currencyCode,
    String periodLabel = 'Current Period',
  }) async {
    emit(state.copyWith(exporting: true));
    final result = await _exporter.call(
      periodLabel: periodLabel,
      currencyCode: currencyCode,
      entries: state.entries,
      shoeboxSummary: state.shoeboxSummary,
    );
    emit(state.copyWith(lastExport: result, exporting: false));
    return result;
  }

  void _recompute({
    List<ReconciliationEntry>? entries,
    List<ReceiptLineItem>? receipts,
    int? outlierThresholdCents,
    String? selectedReceiptId,
    bool clearSelectedReceipt = false,
    Set<String>? resolvedDuplicateIds,
    Set<String>? excludedReceiptIds,
  }) {
    final nextReceipts = receipts ?? state.receipts;
    final nextThreshold = outlierThresholdCents ?? state.outlierThresholdCents;
    final nextExcluded = excludedReceiptIds ?? state.excludedReceiptIds;
    final included = nextReceipts
        .where((r) => !nextExcluded.contains(r.id))
        .toList();
    final summary = ReceiptShoeboxAnalyzer.analyze(
      included,
      outlierThresholdCents: nextThreshold,
    );

    emit(
      state.copyWith(
        entries: entries,
        receipts: nextReceipts,
        shoeboxSummary: summary,
        outlierThresholdCents: nextThreshold,
        selectedReceiptId: selectedReceiptId,
        clearSelectedReceipt: clearSelectedReceipt,
        resolvedDuplicateIds: resolvedDuplicateIds,
        excludedReceiptIds: nextExcluded,
      ),
    );
  }
}
