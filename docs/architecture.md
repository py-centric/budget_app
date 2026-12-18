# Architecture - Budget App

> Sovereign personal and business financial planning and ledger portal.
> PyCentric Layer 3 (L3) product - version 1.0.0 - license `AGPL-3.0-only` - engagement tier: internal - forking allowed.

## System Overview

Budget App is an offline-first financial management platform. All monetary values are stored as integer ZAR cents in a local SQLite database (schema v30); there is zero cloud telemetry. Three client surfaces share the same integer-cents domain model:

- **Flutter app (`budget_app/`)** - the primary Material 3 Expressive client (surface target `flutter-m3e`) for Android, iOS, Linux, macOS, Windows, and Flutter web. It follows Clean Architecture with `flutter_bloc` / `hydrated_bloc` state management and a decomposed DAO persistence tier over `sqflite`.
- **Web SPA (`web/`)** - a sovereign offline TypeScript single-page app (`@pycentric/budget-stokvel-ledger`) built with Vite, tested with Bun, and deployed as static files to Afrihost (`web/dist-afrihost/`). The dev and preview servers bind to `127.0.0.1:5234`.
- **Desktop shell (`src-tauri/`)** - a Tauri v2 native desktop wrapper (`Cargo.toml`, `tauri.conf.json`, `capabilities/`) around the web surface.

Supporting repository assets include `Taskfile.yml` (go-task automation), `specs/` (SpecKit feature plans, e.g. `specs/034-disposable-budgets/plan.md`), `budget_app/docs/` (Sphinx documentation portal), `.github/` (GitHub Actions CI), `deploy/` and `packaging/` (release and distribution assets), and `tests/` / `loadtests/` (repository-level verification).

```mermaid
flowchart TD
    USER["User (mobile / desktop / browser)"]

    subgraph FlutterSurface ["budget_app/ (Flutter M3 Expressive app)"]
        MAIN["lib/main.dart (bootstrap)"]
        FEAT["lib/features/ (37 Clean Architecture modules)"]
        BLOC["flutter_bloc + hydrated_bloc state"]
        FLAGS["lib/core/feature_flags/ (Personal / Business / Combined)"]
        DAO["lib/core/database/ (decomposed DAOs)"]
        DB["SQLite via sqflite (schema v30, integer ZAR cents)"]
    end

    subgraph WebSurface ["web/ (sovereign offline SPA)"]
        VITE["Vite dev/preview server (127.0.0.1:5234)"]
        SPA["src/main.ts + src/domain/ + src/ports/ + src/ui/"]
        STATIC["dist-afrihost/ (Afrihost static deploy)"]
    end

    TAURI["src-tauri/ (Tauri v2 desktop shell)"]
    PREVIEW["Static preview (port 8080)"]

    USER --> MAIN
    MAIN --> FEAT
    FEAT <--> BLOC
    BLOC --> FLAGS
    FEAT --> DAO
    DAO --> DB
    USER --> VITE
    VITE --> SPA
    SPA --> STATIC
    TAURI --> SPA
    STATIC --> PREVIEW
```

## Runtime Flow

### Flutter ledger write path

The primary flow is a user recording an expense: the UI dispatches a BLoC event, a domain use case executes, and a DAO writes integer-cent rows into SQLite. State then flows back up to rebuild the ledger and dashboard summaries.

```mermaid
sequenceDiagram
    participant U as User
    participant UI as features/budget UI
    participant B as BudgetBloc (flutter_bloc)
    participant UC as Domain use case
    participant R as Repository implementation
    participant D as TransactionDao (lib/core/database)
    participant S as SQLite (sqflite)

    U->>UI: Tap Add Expense (FAB)
    UI->>B: AddExpense event
    B->>UC: Execute use case
    UC->>R: Persist transaction (integer ZAR cents)
    R->>D: insert()
    D->>S: INSERT INTO transactions
    S-->>D: row id
    D-->>R: Transaction entity
    R-->>UC: Result
    UC-->>B: New state
    B-->>UI: Rebuild ledger + summaries
    UI-->>U: Updated dashboard
```

### Web SPA boot path

```mermaid
sequenceDiagram
    participant B as Browser
    participant V as Vite server (127.0.0.1:5234)
    participant M as web/src/main.ts
    participant D as web/src/domain
    participant P as web/src/ports

    B->>V: GET / (bun run dev)
    V-->>B: index.html + bundled TypeScript
    B->>M: Boot SPA
    M->>D: Load integer-cents domain model
    D->>P: Read/write via port adapters
    P-->>D: Local ledger state
    D-->>M: Render data
    M-->>B: UI update (web/src/ui)
```

Export and backup flows run fully on-device: `pdf` / `printing` render invoices and statements, `csv` and `excel` generate CSV/XLSX exports, `share_plus` hands files to the OS share sheet, and the backup feature copies the SQLite database to local storage.

## Directory Structure

| Path | Role |
|:---|:---|
| `budget_app/` | Primary Flutter application (Android, iOS, Linux, macOS, Windows, web targets) |
| `budget_app/lib/main.dart` | Application bootstrap entry point |
| `budget_app/lib/core/` | Shared infrastructure: `accessibility/`, `constants/`, `data/`, `database/`, `di/`, `feature_flags/`, `localization/`, `notifications/`, `theme/`, `utils/`, `widgets/` |
| `budget_app/lib/features/` | 37 Clean Architecture feature modules (full list below) |
| `budget_app/lib/shared/` | Cross-feature widgets and models |
| `budget_app/test/`, `budget_app/tests/` | Unit, widget, and integration tests |
| `budget_app/scripts/` | Tooling, including `version_bump.dart` (auto-detects bump type from git log) |
| `budget_app/docs/` | Sphinx portal: `conf.py`, `*.rst` pages, `generate_diagrams.py`, `requirements.txt`, `_build/`, `diagrams/` |
| `budget_app/android/`, `budget_app/ios/`, `budget_app/linux/`, `budget_app/macos/`, `budget_app/windows/`, `budget_app/web/` | Platform runner projects |
| `budget_app/coverage/` | Test coverage output (`lcov.info`, `coverage.json`) |
| `budget_app/tokens/` | W3C design tokens for Material 3 theming |
| `web/` | Sovereign offline SPA: `src/domain/`, `src/ports/`, `src/ui/`, `src/utils/`, `main.ts`, `splash.ts`, `styles.css`, `vite.config.ts`, `tsconfig.json`, `bun.lock`, `scripts/`, `crawler/` |
| `web/dist-afrihost/` | Static build output for Afrihost hosting |
| `src-tauri/` | Tauri v2 desktop shell: `Cargo.toml`, `Cargo.lock`, `build.rs`, `tauri.conf.json`, `capabilities/`, `src/`, `gen/`, `icons/` |
| `specs/` | SpecKit feature specifications and plans (e.g. `034-disposable-budgets/plan.md`) |
| `docs/` | Repository-level documentation (including this file) |
| `tests/`, `loadtests/` | Repository-level test and load-test assets |
| `deploy/`, `packaging/`, `dist/` | Deployment, packaging, and distribution artifacts |
| `business/`, `prototype/`, `submodules/` | Business assets, prototype material, and git submodules |
| `Taskfile.yml` | go-task automation (test, analyze, edition builds, docs) |
| `pc.toml`, `sut.yaml`, `tea.db` | PyCentric project manifest, system-under-test config, tea ledger |
| `.github/` | GitHub Actions CI workflows (Flutter SDK pinned stable, ubuntu-latest) |
| `AGENTS.md`, `PROJECT.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md` | Project governance and contributor documentation |

### Feature modules (`budget_app/lib/features/`)

```text
accounts/          app_lock/          attachments/       auto_categorizer/
backup/            bill_splitting/    budget_alerts/     budget_templates/
budget/            business_tools/    calendar/          cash_flow_forecast/
credit_cards/      dashboard_customization/              debt_payoff/
dividends/         emergency_fund/    export/            financial_health/
financial_tools/   gamification/      investments/       loans/
milestones/        net_worth/         payroll/           physical_assets/
reconciliation/    recurring_bills/   recurring_templates/                reminders/
savings/           settings/          spending_trends/   splash/
tags/              tax_estimation/
```

## Dependencies & Surfaces

### Flutter dependencies (`budget_app/pubspec.yaml`)

App version `1.0.0+1`, Dart SDK `^3.11.1`, `publish_to: none`.

| Package | Constraint | Role |
|:---|:---|:---|
| `flutter_bloc` | ^8.1.6 | Reactive BLoC state management |
| `hydrated_bloc` | ^9.1.5 | Persisted BLoC state (feature flags, preferences) |
| `equatable` | ^2.0.5 | Value equality for entities and states |
| `sqflite` | ^2.3.3+1 | SQLite persistence (mobile) |
| `sqflite_common_ffi` | ^2.3.3+1 | SQLite via FFI (desktop/test) |
| `path`, `path_provider` | ^1.9.0, ^2.1.5 | File system paths for database, exports, backups |
| `intl` | ^0.20.3 | Localization and formatting (also a `dependency_overrides` entry to keep `table_calendar` resolvable) |
| `uuid` | ^4.5.3 | Entity identifiers |
| `fl_chart` | ^1.1.1 | Balance curves and expense pie charts |
| `pdf`, `printing` | ^3.11.1, ^5.13.2 | Invoice/statement PDF generation and printing |
| `csv`, `excel` | ^6.0.0, ^4.0.0 | CSV and XLSX export |
| `share_plus`, `file_picker` | ^12.0.1, ^8.0.0 | OS share sheet and file selection |
| `flutter_secure_storage` | ^10.0.0 | Hardware-backed PIN/secret storage |
| `local_auth` | ^2.3.0 | Biometric app lock (Touch ID / Face ID) |
| `crypto` | ^3.0.0 | Hashing for backup integrity |
| `flutter_local_notifications` | ^18.0.0 | Recurring bill and milestone reminders |
| `table_calendar`, `timezone` | ^3.1.0, ^0.10.0 | Calendar views and scheduling |
| `flutter_slidable` | ^4.0.3 | Swipe actions on ledger rows |
| `material_ui`, `cupertino_ui`, `cupertino_icons` | ^1.12.0, ^1.1.8, ^1.0.8 | Material 3 / Cupertino UI kits (Flutter 3.50 split) |

Dev dependencies: `flutter_test`, `flutter_lints` (^6.0.0), `bloc_test` (^9.1.7), `mocktail` (^1.0.4), `coverage` (^1.11.0).

### Web surface (`web/package.json`)

Package `@pycentric/budget-stokvel-ledger`, license `AGPL-3.0-only`, toolchain Vite + TypeScript + Bun.

| Script | Command |
|:---|:---|
| `dev` | `vite --host 127.0.0.1 --port 5234` |
| `build` | `vite build` |
| `preview` | `vite preview --host 127.0.0.1 --port 5234` |
| `test` | `bun test` |
| `typecheck` | `tsc --noEmit` |
| `clean` | `rm -rf dist-afrihost` |

### Surfaces (`pc_surfaces`)

| Surface | Status | Target | Notes |
|:---|:---|:---|:---|
| UI | required | `flutter-m3e` | Primary Flutter Material 3 Expressive app (`budget_app/`); sovereign offline web SPA (`web/`, Afrihost static) and Tauri v2 desktop shell (`src-tauri/`) share the integer ZAR cents domain |
| TUI | none | none | - |
| CLI | none | none | - |
| MCP | none | none | - |

### Verified ports

| Port | Usage |
|:---|:---|
| 5234 | Vite dev and preview server for `web/` (`127.0.0.1:5234`, per `web/package.json`) |
| 8080 | Verified local HTTP port for static preview/serving of the built web SPA |

## Feature Flags & Release Editions

Release editions are gated by `hydrated_bloc`-backed feature flags in `budget_app/lib/core/feature_flags/`:

- **Personal Edition** - personal finance feature set.
- **Business Edition** - invoicing, payroll, inventory, and business tooling.
- **Combined Edition** - full feature set (default).

Editions are built and run via `Taskfile.yml` targets (`task build:personal`, `task build:apk:business`, `task dev:combined`, etc.). The SQLite schema (v30) stores all amounts as integer cents, with 8 newer DAOs backing Cash Flow Forecast, Budget Alerts, Milestones, Recurring Bills, Offline Auto-Categorizer, Physical Assets & Depreciation, Dividends, and Payroll & Payslips.

## Data Layer

The persistence tier decomposes queries into single-responsibility DAOs under `budget_app/lib/core/database/`, coordinated by a `LocalDatabase` class:

- `AccountDao` - bank accounts, balances, net worth queries.
- `BudgetDao` - budget periods, metadata, duplication.
- `CategoryDao` - custom and default categories.
- `CategoryLimitDao` - spending thresholds and alert calculations.
- `EmergencyFundDao` - emergency fund targets and balances.
- `FinancialToolsDao` - saved calculations and scratchpad state.
- `InvoiceDao` - client invoices and itemized billing.
- `LoanDao` - loan agreements, debt balances, payment logs.
- `TransactionDao` - income/expense ledger entries with account filtering.

All data stays on-device (offline-first per the project constitution). Backup/restore copies the SQLite file to local storage; exports produce CSV, PDF, and XLSX via `share_plus`.

## Build, Test & Documentation

```bash
# From the repository root (go-task)
task test               # Full automated test suite (1,270+ tests)
task analyze            # Static analysis
task lint               # Linting
task build:all          # All 3 Linux desktop editions
task build:apk:all      # All 3 Android APK editions
task dev:combined       # Run Combined Edition
task docs               # Sphinx documentation portal

# From budget_app/
flutter pub get
flutter test --coverage
flutter analyze         # 0 errors, 0 warnings, 0 infos gate
sphinx-build -W -b html docs/ docs/_build/
dart run scripts/version_bump.dart [patch|minor|major] [--dry-run]

# From web/
bun run dev             # Vite on 127.0.0.1:5234
bun run build
bun run typecheck
bun test
```

CI runs on GitHub Actions (`.github/`, ubuntu-latest, pinned stable Flutter SDK) per feature plan `029-github-actions-ci`.

## Related Documentation

- [budget_app/docs/architecture.rst](../budget_app/docs/architecture.rst) - Sphinx architecture and DAO reference
- [budget_app/docs/feature_flags.rst](../budget_app/docs/feature_flags.rst) - release editions
- [budget_app/docs/dependencies.rst](../budget_app/docs/dependencies.rst) - dependency and license inventory
- [budget_app/docs/getting_started.rst](../budget_app/docs/getting_started.rst) - setup guide
- [AGENTS.md](../AGENTS.md) - development guidelines and feature plan index
