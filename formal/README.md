# Budget & Stokvel Ledger Formal Verification (`formal/`)

This repository maintains two complementary Lean 4.30.0 verification directories:

- **`../proofs/` (`BudgetAppProofs`)**: Core double-entry journal conservation, zero-based envelope allocation conservation, debt payoff strict monotonicity, and offline-only zero-egress proofs using Mathlib (`v4.30.0`), registered in `pc_formal_proofs`.
- **`formal/` (`BudgetApp`)**: Zero-Mathlib Lean 4.30.0 proofs and native exporter (`budget_app_export`) covering South African treasury invariants alongside SA Bank Statement & Fee Reconciliation workflows:
  - Odd-cent BigInt ZAR split conservation (`enterprise.ts:splitTransaction`, `computeNetWorth`)
  - SA IBT prepaid electricity marginal block monotonicity and load-shedding reserve gap (`utilities.ts`)
  - Stokvel payout pot conservation, shortfall identity, and progress bounds (`stokvel.ts`)
  - Deterministic certificate (`dist/verified_certificate.json`), test vector (`dist/test_vectors.json`), and Tea 1.3.0 contract suite (`../tests/tea/generated/fv_contract_suite.tea`) generation

## Local Verification

```bash
cd formal
lake build
lake exe budget_app_export
cd ../web
bun test src/domain/lean4-differential.test.ts
```

## Guarantees

- `sorry` count: 0
- `admit` count: 0
- Custom axioms: 0 (standard Lean 4 axioms only)
- Mathlib dependency in `formal/`: none (builds offline in seconds)
