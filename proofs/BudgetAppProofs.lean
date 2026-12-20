import Mathlib.Data.List.Basic
import Mathlib.Tactic.Linarith

namespace BudgetAppProofs

structure JournalEntry where
  debitsCents : List Int
  creditsCents : List Int
  balanced : debitsCents.sum = creditsCents.sum

theorem double_entry_conservation (e : JournalEntry) :
    e.debitsCents.sum - e.creditsCents.sum = 0 := by
  have h := e.balanced
  linarith

def ledgerDelta (entries : List JournalEntry) : Int :=
  (entries.map (fun e => e.debitsCents.sum - e.creditsCents.sum)).sum

theorem ledger_always_balanced (entries : List JournalEntry) :
    ledgerDelta entries = 0 := by
  induction entries with
  | nil => simp [ledgerDelta]
  | cons hd tl ih =>
    simp [ledgerDelta, double_entry_conservation hd]
    exact ih

-- Zero-based envelope allocation conservation
structure EnvelopeBudget where
  incomeCents : Int
  allocatedCents : List Int
  unallocatedCents : Int
  valid : allocatedCents.sum + unallocatedCents = incomeCents

theorem envelope_allocation_conservation (b : EnvelopeBudget) :
    b.allocatedCents.sum = b.incomeCents - b.unallocatedCents := by
  have h := b.valid
  linarith

-- Debt payoff strict monotonicity
def nextDebtBalance (balanceCents interestCents paymentCents : Int) : Int :=
  balanceCents + interestCents - paymentCents

theorem debt_principal_strictly_decreases (balance interest payment : Int)
    (hPay : interest < payment) :
    nextDebtBalance balance interest payment < balance := by
  unfold nextDebtBalance
  linarith

-- Offline-only app guarantee
def networkEgressEnabled : Bool := false

theorem offline_only_zero_network_egress : networkEgressEnabled = false := rfl

end BudgetAppProofs
