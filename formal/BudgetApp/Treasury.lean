/-
  SPDX-License-Identifier: AGPL-3.0-only
  Budget & Stokvel Ledger Formal Verification Models (Zero-Mathlib, Lean 4.30.0)

  Covers:
  1. Odd-cent BigInt ZAR split conservation (enterprise.ts: splitTransaction, computeNetWorth)
  2. SA IBT prepaid electricity marginal block monotonicity & reserve gap (utilities.ts)
  3. Stokvel payout pot conservation, shortfall identity & rotation symmetry (stokvel.ts)
-/

namespace BudgetApp.Treasury

/-! ## 1. Odd-Cent BigInt ZAR Split Conservation -/

/-- Exact parity with `enterprise.ts:splitTransaction` validation rules. -/
def isValidSplit (originalCents : Nat) (splits : List Nat) : Bool :=
  decide (splits.length >= 2) &&
  splits.all (fun s => decide (s > 0)) &&
  decide (splits.sum = originalCents)

theorem valid_split_conserves_cents (originalCents : Nat) (splits : List Nat)
    (h : isValidSplit originalCents splits = true) :
    splits.sum = originalCents := by
  unfold isValidSplit at h
  simp only [Bool.and_eq_true, decide_eq_true_eq] at h
  exact h.2

theorem valid_split_min_two_lines (originalCents : Nat) (splits : List Nat)
    (h : isValidSplit originalCents splits = true) :
    splits.length >= 2 := by
  unfold isValidSplit at h
  simp only [Bool.and_eq_true, decide_eq_true_eq] at h
  exact h.1.1

theorem valid_split_all_positive (originalCents : Nat) (splits : List Nat) (line : Nat)
    (h : isValidSplit originalCents splits = true)
    (hMem : line ∈ splits) :
    line > 0 := by
  unfold isValidSplit at h
  simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at h
  exact h.1.2 line hMem

/-- Canonical even split assigning odd-cent remainder `total % n` to the first line. -/
def splitEvenWithRemainder (totalCents n : Nat) : List Nat :=
  if n = 0 then []
  else
    let base := totalCents / n
    let rem := totalCents % n
    (base + rem) :: List.replicate (n - 1) base

private theorem sum_replicate_nat (k x : Nat) : (List.replicate k x).sum = k * x := by
  induction k with
  | zero => simp
  | succ k ih =>
    simp [List.replicate, List.sum_cons, ih, Nat.succ_mul]
    omega

theorem split_even_odd_cent_len (totalCents n : Nat) (hn : n >= 1) :
    (splitEvenWithRemainder totalCents n).length = n := by
  unfold splitEvenWithRemainder
  have hne : n ≠ 0 := by omega
  simp only [hne, ↓reduceIte, List.length_cons, List.length_replicate]
  omega

theorem split_even_odd_cent_conserves (totalCents n : Nat) (hn : n >= 1) :
    (splitEvenWithRemainder totalCents n).sum = totalCents := by
  unfold splitEvenWithRemainder
  have hne : n ≠ 0 := by omega
  simp only [hne, ↓reduceIte, List.sum_cons, sum_replicate_nat]
  have hdiv : n * (totalCents / n) + totalCents % n = totalCents := Nat.div_add_mod totalCents n
  have hsplit : (n - 1) * (totalCents / n) + totalCents / n = n * (totalCents / n) := by
    have hsucc : (n - 1) + 1 = n := by omega
    calc (n - 1) * (totalCents / n) + totalCents / n
        = (n - 1) * (totalCents / n) + 1 * (totalCents / n) := by rw [Nat.one_mul]
      _ = ((n - 1) + 1) * (totalCents / n) := by rw [Nat.add_mul]
      _ = n * (totalCents / n) := by rw [hsucc]
  omega

theorem split_even_odd_cent_valid (totalCents n : Nat) (hn : n >= 2) (hMin : totalCents >= n) :
    isValidSplit totalCents (splitEvenWithRemainder totalCents n) = true := by
  unfold isValidSplit
  have hne : n ≠ 0 := by omega
  have hlen : (splitEvenWithRemainder totalCents n).length = n :=
    split_even_odd_cent_len totalCents n (by omega)
  have hsum : (splitEvenWithRemainder totalCents n).sum = totalCents :=
    split_even_odd_cent_conserves totalCents n (by omega)
  have hbasePos : totalCents / n > 0 := Nat.div_pos hMin (by omega)
  have hallPos : (splitEvenWithRemainder totalCents n).all (fun s => decide (s > 0)) = true := by
    unfold splitEvenWithRemainder
    simp only [hne, ↓reduceIte, List.all_cons, List.all_eq_true, decide_eq_true_eq,
      Bool.and_eq_true]
    refine ⟨by omega, ?_⟩
    intro x hx
    have : x = totalCents / n := List.eq_of_mem_replicate hx
    omega
  simp only [Bool.and_eq_true, decide_eq_true_eq, hlen, hsum, hallPos]
  exact ⟨⟨hn, trivial⟩, trivial⟩

/-- `enterprise.ts:computeNetWorth` conservation identity in integer cents. -/
def computeNetWorthCents (openingBalance assets liabilities netFlow : Int) : Int × Int × Int × Int :=
  let cash := openingBalance + netFlow
  let totAssets := assets + (if cash > 0 then cash else 0)
  let totLiabilities := liabilities + (if cash < 0 then -cash else 0)
  (totAssets, totLiabilities, cash, totAssets - totLiabilities)

theorem net_worth_conservation (openingBalance assets liabilities netFlow : Int) :
    let (_, _, cash, nw) := computeNetWorthCents openingBalance assets liabilities netFlow
    nw = assets - liabilities + cash := by
  unfold computeNetWorthCents
  by_cases hpos : openingBalance + netFlow > 0
  · have hneg : ¬(openingBalance + netFlow < 0) := by omega
    simp [hpos, hneg]
    omega
  · by_cases hneg : openingBalance + netFlow < 0
    · simp [hpos, hneg]
      omega
    · simp [hpos, hneg]
      omega

/-! ## 2. SA IBT Prepaid Electricity Marginal Block Monotonicity -/

def saBlock1LimitTenths : Nat := 3500
def saBlock2LimitTenths : Nat := 6000
def saBlock1RateCents : Nat := 265
def saBlock2RateCents : Nat := 325
def saBlock3RateCents : Nat := 395

/-- Marginal tariff rate (cents per 1.0 kWh) for default SA prepaid blocks in `utilities.ts`. -/
def saMarginalRateCentsPerKwh (cumulativeKwhTenths : Nat) : Nat :=
  if cumulativeKwhTenths < saBlock1LimitTenths then saBlock1RateCents
  else if cumulativeKwhTenths < saBlock2LimitTenths then saBlock2RateCents
  else saBlock3RateCents

theorem sa_ibt_strict_tier_rates :
    saBlock1RateCents < saBlock2RateCents ∧ saBlock2RateCents < saBlock3RateCents := by
  decide

theorem sa_ibt_marginal_rate_monotone (k1 k2 : Nat) (h : k1 <= k2) :
    saMarginalRateCentsPerKwh k1 <= saMarginalRateCentsPerKwh k2 := by
  unfold saMarginalRateCentsPerKwh saBlock1LimitTenths saBlock2LimitTenths
    saBlock1RateCents saBlock2RateCents saBlock3RateCents
  by_cases h1 : k1 < 3500 <;> by_cases h2 : k1 < 6000 <;>
    by_cases h3 : k2 < 3500 <;> by_cases h4 : k2 < 6000 <;>
    simp [h1, h2, h3, h4] <;> omega

theorem sa_ibt_marginal_rate_bounds (k : Nat) :
    saBlock1RateCents <= saMarginalRateCentsPerKwh k ∧
    saMarginalRateCentsPerKwh k <= saBlock3RateCents := by
  unfold saMarginalRateCentsPerKwh saBlock1LimitTenths saBlock2LimitTenths
    saBlock1RateCents saBlock2RateCents saBlock3RateCents
  by_cases h1 : k < 3500 <;> by_cases h2 : k < 6000 <;> simp [h1, h2]

/-- Pure integer-tenths prepaid purchase allocation matching `utilities.ts:calculatePrepaidPurchase`. -/
def buyBlockKwhTenths (remainingCents cursorKwhTenths rate : Nat) (limitOpt : Option Nat) : Nat × Nat :=
  let safeRate := if rate > 0 then rate else 1
  let affordable := (remainingCents * 10) / safeRate
  match limitOpt with
  | some limit =>
    if cursorKwhTenths >= limit || affordable = 0 then (0, 0)
    else
      let capacity := limit - cursorKwhTenths
      let bought := if affordable < capacity then affordable else capacity
      let rawCost := if bought = affordable then remainingCents else (bought * safeRate + 5) / 10
      let cost := if rawCost > remainingCents then remainingCents else rawCost
      (bought, cost)
  | none =>
    if affordable = 0 then (0, 0)
    else (affordable, remainingCents)

def calculateSaPrepaidPurchase (amountCents priorKwhTenths : Nat) : Nat × Nat :=
  let (k1, c1) := buyBlockKwhTenths amountCents priorKwhTenths saBlock1RateCents (some saBlock1LimitTenths)
  let rem1 := amountCents - c1
  let cur1 := priorKwhTenths + k1
  let (k2, c2) := buyBlockKwhTenths rem1 cur1 saBlock2RateCents (some saBlock2LimitTenths)
  let rem2 := rem1 - c2
  let cur2 := cur1 + k2
  let (k3, c3) := buyBlockKwhTenths rem2 cur2 saBlock3RateCents none
  (k1 + k2 + k3, c1 + c2 + c3)

private theorem clamp_le (raw rem : Nat) : (if raw > rem then rem else raw) <= rem := by
  by_cases h : raw > rem <;> simp [h] <;> omega

theorem buy_block_cost_le_remaining (rem cursor rate : Nat) (lim : Option Nat) :
    (buyBlockKwhTenths rem cursor rate lim).2 <= rem := by
  unfold buyBlockKwhTenths
  dsimp only
  cases lim with
  | none =>
    dsimp only
    by_cases h0 : (rem * 10) / (if rate > 0 then rate else 1) = 0
    · simp [h0]
    · simp [h0]
  | some limit =>
    dsimp only
    by_cases hskip : (decide (cursor >= limit) || decide ((rem * 10) / (if rate > 0 then rate else 1) = 0)) = true
    · simp only [hskip, ↓reduceIte]
      exact Nat.zero_le rem
    · simp only [hskip, Bool.false_eq_true, ↓reduceIte]
      exact clamp_le _ rem

theorem sa_prepaid_spend_le_amount (amountCents priorKwhTenths : Nat) :
    (calculateSaPrepaidPurchase amountCents priorKwhTenths).2 <= amountCents := by
  unfold calculateSaPrepaidPurchase
  generalize h1eq : buyBlockKwhTenths amountCents priorKwhTenths saBlock1RateCents (some saBlock1LimitTenths) = b1
  have h1 : b1.2 <= amountCents := by
    rw [← h1eq]
    exact buy_block_cost_le_remaining amountCents priorKwhTenths saBlock1RateCents (some saBlock1LimitTenths)
  dsimp only
  generalize h2eq : buyBlockKwhTenths (amountCents - b1.2) (priorKwhTenths + b1.1) saBlock2RateCents (some saBlock2LimitTenths) = b2
  have h2 : b2.2 <= amountCents - b1.2 := by
    rw [← h2eq]
    exact buy_block_cost_le_remaining (amountCents - b1.2) (priorKwhTenths + b1.1) saBlock2RateCents (some saBlock2LimitTenths)
  generalize h3eq : buyBlockKwhTenths (amountCents - b1.2 - b2.2) (priorKwhTenths + b1.1 + b2.1) saBlock3RateCents none = b3
  have h3 : b3.2 <= amountCents - b1.2 - b2.2 := by
    rw [← h3eq]
    exact buy_block_cost_le_remaining (amountCents - b1.2 - b2.2) (priorKwhTenths + b1.1 + b2.1) saBlock3RateCents none
  omega

/-- Load-shedding backup reserve scales monotonically with Eskom stage 0..8. -/
def recommendedReserveCents (baseCents perStageCents stage : Nat) : Nat :=
  baseCents + stage * perStageCents

theorem load_shedding_reserve_monotone (baseCents perStageCents s1 s2 : Nat)
    (h : s1 <= s2) :
    recommendedReserveCents baseCents perStageCents s1 <=
    recommendedReserveCents baseCents perStageCents s2 := by
  unfold recommendedReserveCents
  exact Nat.add_le_add_left (Nat.mul_le_mul_right perStageCents h) baseCents

def reserveGapCents (recommended funded : Nat) : Nat :=
  recommended - funded

theorem reserve_gap_covers_recommended (recommended funded : Nat) :
    recommended <= funded + reserveGapCents recommended funded := by
  unfold reserveGapCents
  omega

/-! ## 3. Stokvel Payout Pot Conservation -/

structure StokvelTotals where
  potCents                : Nat
  disbursedCents          : Nat
  availableBalanceCents   : Int
  expectedMonthlyPotCents : Nat
  deriving Repr, DecidableEq

/-- Exact mirror of `stokvel.ts:summarizeStokvel` pot/disbursement accounting. -/
def computeStokvelTotals (contributions payouts : List Nat) (monthlyTargetCents memberCount : Nat) :
    StokvelTotals :=
  let pot := contributions.sum
  let disbursed := payouts.sum
  { potCents := pot
  , disbursedCents := disbursed
  , availableBalanceCents := (pot : Int) - (disbursed : Int)
  , expectedMonthlyPotCents := monthlyTargetCents * memberCount }

theorem stokvel_pot_conservation (contributions payouts : List Nat) (target members : Nat) :
    let s := computeStokvelTotals contributions payouts target members
    s.availableBalanceCents + (s.disbursedCents : Int) = (s.potCents : Int) := by
  simp only [computeStokvelTotals]
  omega

theorem stokvel_no_overdraft_nonneg (contributions payouts : List Nat) (target members : Nat)
    (hLe : payouts.sum <= contributions.sum) :
    (computeStokvelTotals contributions payouts target members).availableBalanceCents >= 0 := by
  simp only [computeStokvelTotals]
  omega

def memberShortfallCents (expected paid : Nat) : Nat :=
  expected - paid

theorem stokvel_shortfall_exact_when_underpaid (expected paid : Nat) (h : paid <= expected) :
    paid + memberShortfallCents expected paid = expected := by
  unfold memberShortfallCents
  omega

theorem stokvel_full_cycle_pot_conservation (memberCount monthlyTarget : Nat) :
    (List.replicate memberCount monthlyTarget).sum =
    (computeStokvelTotals [] [] monthlyTarget memberCount).expectedMonthlyPotCents := by
  simp only [computeStokvelTotals, sum_replicate_nat, Nat.mul_comm]

theorem stokvel_progress_bps_le_10000 (collected expected : Nat)
    (_hPos : expected > 0) (hLe : collected <= expected) :
    collected * 10000 / expected <= 10000 := by
  have h1 : collected * 10000 <= expected * 10000 := Nat.mul_le_mul_right 10000 hLe
  exact Nat.div_le_of_le_mul h1

end BudgetApp.Treasury
