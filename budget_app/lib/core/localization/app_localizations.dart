import 'package:material_ui/material_ui.dart';

class AppLocalizations {
  final Locale locale;

  AppLocalizations(this.locale);

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  static const List<Locale> supportedLocales = [Locale('en'), Locale('es')];

  static const Map<String, Map<String, String>> _localizedValues = {
    'en': {
      'app_title': 'Budget App',
      'home': 'Home',
      'transactions': 'Transactions',
      'budgets': 'Budgets',
      'reports': 'Reports',
      'settings': 'Settings',
      'add': 'Add',
      'edit': 'Edit',
      'delete': 'Delete',
      'cancel': 'Cancel',
      'done': 'Done',
      'save': 'Save',
      'confirm': 'Confirm',
      'amount': 'Amount',
      'description': 'Description',
      'date': 'Date',
      'category': 'Category',
      'account': 'Account',
      'total': 'Total',
      'balance': 'Balance',
      'income': 'Income',
      'expense': 'Expense',
      'transfer': 'Transfer',
      'no_data': 'No data available',
      'loading': 'Loading...',
      'error': 'An error occurred',
      'retry': 'Retry',
      'search': 'Search',
      'filter': 'Filter',
      'sort': 'Sort',
      'all': 'All',
      'none': 'None',
      'credit_cards': 'Credit Cards',
      'investments': 'Investments',
      'savings': 'Savings',
      'debts': 'Debts',
      'net_worth': 'Net Worth',
      'recent_transactions': 'Recent Transactions',
      'budget_overview': 'Budget Overview',
      'upcoming_bills': 'Upcoming Bills',
      'spending_chart': 'Spending Chart',
      'savings_goals': 'Savings Goals',
      'dashboard_settings': 'Dashboard Settings',
      'split_bill': 'Split Bill',
      'tax_estimation': 'Tax Estimation',
      'achievements': 'Achievements',
      'streak': 'Streak',
      'cash_flow_forecast': 'Cash Flow Forecast',
      'budget_alerts': 'Budget Alerts',
      'milestones': 'Budget Milestones',
      'recurring_bills': 'Recurring Bills',
      'category_learning': 'Category Learning',
      'physical_assets': 'Physical Assets',
      'dividends': 'Dividends',
      'portfolio_rebalancer': 'Portfolio Rebalancer',
      'payroll': 'Payroll',
      'inventory_catalog': 'Inventory Catalog',
      'invoice_pipeline': 'Invoice Pipeline',
      'language': 'Language',
    },
    'es': {
      'app_title': 'Budget App',
      'home': 'Inicio',
      'transactions': 'Transacciones',
      'budgets': 'Presupuestos',
      'reports': 'Informes',
      'settings': 'Configuracion',
      'add': 'Agregar',
      'edit': 'Editar',
      'delete': 'Eliminar',
      'cancel': 'Cancelar',
      'done': 'Listo',
      'save': 'Guardar',
      'confirm': 'Confirmar',
      'amount': 'Monto',
      'description': 'Descripcion',
      'date': 'Fecha',
      'category': 'Categoria',
      'account': 'Cuenta',
      'total': 'Total',
      'balance': 'Saldo',
      'income': 'Ingreso',
      'expense': 'Gasto',
      'transfer': 'Transferencia',
      'no_data': 'No hay datos disponibles',
      'loading': 'Cargando...',
      'error': 'Ocurrio un error',
      'retry': 'Reintentar',
      'search': 'Buscar',
      'filter': 'Filtrar',
      'sort': 'Ordenar',
      'all': 'Todo',
      'none': 'Ninguno',
      'credit_cards': 'Tarjetas de Credito',
      'investments': 'Inversiones',
      'savings': 'Ahorros',
      'debts': 'Deudas',
      'net_worth': 'Patrimonio Neto',
      'recent_transactions': 'Transacciones Recientes',
      'budget_overview': 'Resumen del Presupuesto',
      'upcoming_bills': 'Facturas Proximas',
      'spending_chart': 'Grafico de Gastos',
      'savings_goals': 'Metas de Ahorro',
      'dashboard_settings': 'Ajustes del Panel',
      'split_bill': 'Dividir Cuenta',
      'tax_estimation': 'Estimacion Fiscal',
      'achievements': 'Logros',
      'streak': 'Racha',
      'cash_flow_forecast': 'Pronostico de Flujo de Caja',
      'budget_alerts': 'Alertas de Presupuesto',
      'milestones': 'Hitos de Presupuesto',
      'recurring_bills': 'Facturas Recurrentes',
      'category_learning': 'Aprendizaje de Categorias',
      'physical_assets': 'Activos Fisicos',
      'dividends': 'Dividendos',
      'portfolio_rebalancer': 'Rebalanceo de Cartera',
      'payroll': 'Nomina',
      'inventory_catalog': 'Catalogo de Inventario',
      'invoice_pipeline': 'Flujo de Facturas',
      'language': 'Idioma',
    },
  };

  String translate(String key) {
    return _localizedValues[locale.languageCode]?[key] ??
        _localizedValues['en']?[key] ??
        key;
  }
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  bool isSupported(Locale locale) {
    return ['en', 'es'].contains(locale.languageCode);
  }

  @override
  Future<AppLocalizations> load(Locale locale) async {
    return AppLocalizations(locale);
  }

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}
