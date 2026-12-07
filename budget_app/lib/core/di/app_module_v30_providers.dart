import 'package:flutter_bloc/flutter_bloc.dart';
import '../../features/auto_categorizer/data/repositories/category_learning_repository.dart';
import '../../features/auto_categorizer/presentation/cubit/auto_categorizer_cubit.dart';
import '../../features/budget/data/datasources/local_database.dart';
import '../../features/budget_alerts/data/repositories/budget_alerts_repository.dart';
import '../../features/business_tools/data/repositories/inventory_repository.dart';
import '../../features/dividends/data/repositories/dividend_repository.dart';
import '../../features/dividends/presentation/cubit/dividend_cubit.dart';
import '../../features/milestones/data/repositories/milestone_repository.dart';
import '../../features/milestones/presentation/cubit/milestone_cubit.dart';
import '../../features/payroll/data/repositories/payroll_repository.dart';
import '../../features/payroll/presentation/cubit/payroll_cubit.dart';
import '../../features/physical_assets/data/repositories/physical_asset_repository.dart';
import '../../features/physical_assets/presentation/cubit/physical_asset_cubit.dart';
import '../../features/reconciliation/presentation/cubit/reconciliation_cubit.dart';
import '../../features/recurring_bills/data/repositories/recurring_bill_repository.dart';
import '../../features/recurring_bills/presentation/cubit/recurring_bill_cubit.dart';

/// Modular DI container for SQLite v30 offline-first repositories and cubits.
class AppModuleV30Providers {
  late final BudgetAlertsRepository budgetAlertsRepository;
  late final MilestoneRepository milestoneRepository;
  late final RecurringBillRepository recurringBillRepository;
  late final CategoryLearningRepository categoryLearningRepository;
  late final PhysicalAssetRepository physicalAssetRepository;
  late final DividendRepository dividendRepository;
  late final PayrollRepository payrollRepository;
  late final InventoryRepository inventoryRepository;

  void init(LocalDatabase db) {
    budgetAlertsRepository = BudgetAlertsRepository(db.milestoneDao);
    milestoneRepository = MilestoneRepository(db.milestoneDao);
    recurringBillRepository = RecurringBillRepository(db.recurringBillDao);
    categoryLearningRepository = CategoryLearningRepository(
      db.categoryLearningDao,
    );
    physicalAssetRepository = PhysicalAssetRepository(db.physicalAssetDao);
    dividendRepository = DividendRepository(db.dividendDao);
    payrollRepository = PayrollRepository(db.payrollDao);
    inventoryRepository = InventoryRepository(
      db.inventoryDao,
      db.invoiceAutomationDao,
    );
  }

  List<RepositoryProvider> get repositoryProviders => [
    RepositoryProvider<BudgetAlertsRepository>(
      create: (_) => budgetAlertsRepository,
    ),
    RepositoryProvider<MilestoneRepository>(create: (_) => milestoneRepository),
    RepositoryProvider<RecurringBillRepository>(
      create: (_) => recurringBillRepository,
    ),
    RepositoryProvider<CategoryLearningRepository>(
      create: (_) => categoryLearningRepository,
    ),
    RepositoryProvider<PhysicalAssetRepository>(
      create: (_) => physicalAssetRepository,
    ),
    RepositoryProvider<DividendRepository>(create: (_) => dividendRepository),
    RepositoryProvider<PayrollRepository>(create: (_) => payrollRepository),
    RepositoryProvider<InventoryRepository>(create: (_) => inventoryRepository),
  ];

  List<BlocProvider> get blocProviders => [
    BlocProvider<MilestoneCubit>(
      create: (_) => MilestoneCubit(milestoneRepository)..loadAll(),
    ),
    BlocProvider<RecurringBillCubit>(
      create: (_) => RecurringBillCubit(recurringBillRepository)..loadAll(),
    ),
    BlocProvider<AutoCategorizerCubit>(
      create: (_) =>
          AutoCategorizerCubit(categoryLearningRepository)..loadRules(),
    ),
    BlocProvider<PhysicalAssetCubit>(
      create: (_) => PhysicalAssetCubit(physicalAssetRepository)..loadAll(),
    ),
    BlocProvider<DividendCubit>(
      create: (_) => DividendCubit(dividendRepository)..loadAll(),
    ),
    BlocProvider<PayrollCubit>(
      create: (_) => PayrollCubit(payrollRepository)..loadAll(),
    ),
    BlocProvider<ReconciliationCubit>(
      create: (_) => ReconciliationCubit(),
    ),
  ];
}
