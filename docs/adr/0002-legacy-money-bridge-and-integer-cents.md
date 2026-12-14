# 0002 - Legacy Money Bridge and Integer Cents Invariant

Date: 2026-12-13
Status: Accepted

## Context

[INV-ZAR-CENTS] requires all monetary storage, math, and serialization to use
integer minor units (64-bit integer cents or BigInt), never floating-point
money. The SQLite v30 schema, all v30+ feature modules, the offline web SPA
(web/src/domain), and the Tauri v2 shell comply fully.

The legacy v1-v29 budget feature (features/budget) predates the invariant:
its SQLite columns are REAL and its domain entities carry double amounts.
Rewriting that surface in one pass would destabilize the GA release.

## Decision

1. All new tables and features store integer cents (INTEGER columns, int/BigInt
   domain types). No new REAL money columns are permitted.
2. The legacy persistence boundary is cent-quantized: every legacy money value
   is snapped to the nearest whole cent in entity/model fromMap and toMap
   (MoneyUnits.quantizeMajorUnits) and in SQL SUM aggregation
   (BudgetDao.getSpentAmountForCategory). REAL columns therefore only ever hold
   exact cent multiples, and sums of cent-quantized doubles stay exact below
   2^53 cents (R 90 trillion), far beyond any realistic ledger.
3. User decimal input is parsed with MoneyUnits.parseDecimalToCents (pure
   BigInt, overflow-guarded) wherever the v30 pipeline accepts amounts.

## Consequences

- Fractional-cent drift cannot accumulate in legacy tables.
- The legacy double domain remains a documented architectural debt. A future
  schema v31 migration should convert legacy REAL money columns to INTEGER
  cents (ROUND(amount * 100)) and flip the legacy entities to int cents,
  removing the bridge entirely.
- Web and Tauri surfaces are strictly BigInt/integer cents with edge-case
  invariant tests (web/src/domain/invariants.test.ts).