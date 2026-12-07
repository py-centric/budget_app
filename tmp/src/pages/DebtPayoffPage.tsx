import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard as CreditCardIcon,
  Landmark,
  Plus,
  Edit3,
  Trash2,
  Lock,
  TrendingDown,
  Flame,
  Snowflake,
  CheckCircle2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CreditCard, Loan } from '../domain/types';
import {
  compareDebtStrategies,
  formatMoney,
  type DebtItemInput,
} from '../domain/financeEngine';
import { FeatureGateService } from '../domain/featureFlags';
import { useBudgetStore } from '../store/useBudgetStore';
import { useI18n } from '../hooks/useI18n';
import { Modal } from '../components/Modal';
import { LoanAmortizationCalculator } from '../components/debt/LoanAmortizationCalculator';

function formatMonthsDuration(months: number): string {
  if (months <= 0) return '0 mo';
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (years === 0) return `${rem} mo`;
  if (rem === 0) return `${years} yr`;
  return `${years} yr ${rem} mo`;
}

export function DebtPayoffPage() {
  const {
    db,
    settings,
    setEdition,
    addCreditCard,
    updateCreditCard,
    deleteCreditCard,
    addLoan,
    updateLoan,
    deleteLoan,
  } = useBudgetStore();
  const { t } = useI18n();

  const canDebtPayoff = FeatureGateService.isEnabled(settings.edition, 'debtPayoff');
  const currency = settings.currency;

  const [extraMonthly, setExtraMonthly] = useState(300);
  const [debtFilter, setDebtFilter] = useState<'all' | 'cards' | 'loans'>('all');

  // Credit Card Modal state
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [ccName, setCcName] = useState('');
  const [ccIssuer, setCcIssuer] = useState('');
  const [ccLast4, setCcLast4] = useState('');
  const [ccBalance, setCcBalance] = useState('');
  const [ccLimit, setCcLimit] = useState('');
  const [ccApr, setCcApr] = useState('21.99');
  const [ccError, setCcError] = useState<string | null>(null);

  // Loan Modal state
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [lnName, setLnName] = useState('');
  const [lnLender, setLnLender] = useState('');
  const [lnBalance, setLnBalance] = useState('');
  const [lnOriginal, setLnOriginal] = useState('');
  const [lnApr, setLnApr] = useState('6.5');
  const [lnPayment, setLnPayment] = useState('');
  const [lnTerm, setLnTerm] = useState('48');
  const [lnError, setLnError] = useState<string | null>(null);

  const debtInputs: DebtItemInput[] = useMemo(() => {
    const cardDebts: DebtItemInput[] = db.creditCards.map((c) => ({
      id: c.id,
      name: c.name,
      balance: c.balance,
      apr: c.apr,
      minPayment: Math.max(25, Math.round(c.balance * 0.03 * 100) / 100),
    }));
    const loanDebts: DebtItemInput[] = db.loans.map((l) => ({
      id: l.id,
      name: l.name,
      balance: l.remainingBalance,
      apr: l.interestRate,
      minPayment: Math.max(25, l.monthlyPayment),
    }));
    return [...cardDebts, ...loanDebts];
  }, [db.creditCards, db.loans]);

  const comparison = useMemo(
    () => compareDebtStrategies(debtInputs, extraMonthly),
    [debtInputs, extraMonthly]
  );

  const baselineNoExtra = useMemo(
    () => compareDebtStrategies(debtInputs, 0),
    [debtInputs]
  );

  if (!canDebtPayoff) {
    return (
      <section className="m3-card p-8 sm:p-10 max-w-xl mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] mx-auto flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          Debt Payoff Planner Gated
        </h1>
        <p className="text-sm text-[var(--md-on-surface-variant)]">
          You are currently running the <strong className="capitalize">{settings.edition}</strong> edition.
          Switch to Personal or Combined edition to unlock Loans, Credit Cards, and Snowball vs.
          Avalanche payoff simulations.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setEdition('combined')}
            className="m3-btn-filled px-5 py-2.5 text-xs font-semibold"
          >
            Switch to Combined Edition
          </button>
          <Link to="/settings" className="m3-btn-outlined px-5 py-2.5 text-xs font-semibold">
            Open Edition Settings
          </Link>
        </div>
      </section>
    );
  }

  const openNewCard = () => {
    setEditingCard(null);
    setCcName('');
    setCcIssuer('');
    setCcLast4('');
    setCcBalance('');
    setCcLimit('10000');
    setCcApr('22.99');
    setCcError(null);
    setCardModalOpen(true);
  };

  const openEditCard = (card: CreditCard) => {
    setEditingCard(card);
    setCcName(card.name);
    setCcIssuer(card.issuer);
    setCcLast4(card.last4);
    setCcBalance(String(card.balance));
    setCcLimit(String(card.creditLimit));
    setCcApr(String(card.apr));
    setCcError(null);
    setCardModalOpen(true);
  };

  const handleSaveCard = (e: React.FormEvent) => {
    e.preventDefault();
    const balance = parseFloat(ccBalance);
    const limit = parseFloat(ccLimit);
    const apr = parseFloat(ccApr);
    if (!ccName.trim()) {
      setCcError('Card name is required.');
      return;
    }
    if (!Number.isFinite(balance) || balance < 0) {
      setCcError('Enter a valid non-negative balance.');
      return;
    }
    if (!Number.isFinite(apr) || apr < 0 || apr > 100) {
      setCcError('Enter a valid APR percentage (0-100).');
      return;
    }
    const payload: Omit<CreditCard, 'id'> = {
      name: ccName.trim(),
      issuer: ccIssuer.trim() || 'Card Issuer',
      last4: ccLast4.trim().slice(-4) || '0000',
      balance: Math.round(balance * 100) / 100,
      creditLimit: Number.isFinite(limit) && limit > 0 ? Math.round(limit * 100) / 100 : Math.max(1000, balance),
      apr: Math.round(apr * 100) / 100,
      statementDay: editingCard?.statementDay ?? 25,
      dueDay: editingCard?.dueDay ?? 18,
    };
    if (editingCard) {
      updateCreditCard({ ...payload, id: editingCard.id });
    } else {
      addCreditCard(payload);
    }
    setCardModalOpen(false);
  };

  const openNewLoan = () => {
    setEditingLoan(null);
    setLnName('');
    setLnLender('');
    setLnBalance('');
    setLnOriginal('');
    setLnApr('6.5');
    setLnPayment('');
    setLnTerm('48');
    setLnError(null);
    setLoanModalOpen(true);
  };

  const openEditLoan = (loan: Loan) => {
    setEditingLoan(loan);
    setLnName(loan.name);
    setLnLender(loan.lender);
    setLnBalance(String(loan.remainingBalance));
    setLnOriginal(String(loan.originalPrincipal));
    setLnApr(String(loan.interestRate));
    setLnPayment(String(loan.monthlyPayment));
    setLnTerm(String(loan.termMonths));
    setLnError(null);
    setLoanModalOpen(true);
  };

  const handleSaveLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const balance = parseFloat(lnBalance);
    const apr = parseFloat(lnApr);
    const payment = parseFloat(lnPayment);
    const orig = parseFloat(lnOriginal);
    const term = parseInt(lnTerm, 10) || 48;

    if (!lnName.trim()) {
      setLnError('Loan name is required.');
      return;
    }
    if (!Number.isFinite(balance) || balance <= 0) {
      setLnError('Remaining balance must be greater than zero.');
      return;
    }
    if (!Number.isFinite(apr) || apr < 0 || apr > 100) {
      setLnError('Enter a valid interest rate (0-100%).');
      return;
    }
    if (!Number.isFinite(payment) || payment <= 0) {
      setLnError('Monthly minimum payment must be greater than zero.');
      return;
    }

    const payload: Omit<Loan, 'id' | 'payments'> = {
      name: lnName.trim(),
      lender: lnLender.trim() || 'Lender',
      remainingBalance: Math.round(balance * 100) / 100,
      originalPrincipal:
        Number.isFinite(orig) && orig >= balance
          ? Math.round(orig * 100) / 100
          : Math.round(balance * 100) / 100,
      interestRate: Math.round(apr * 100) / 100,
      termMonths: Math.max(1, term),
      monthlyPayment: Math.round(payment * 100) / 100,
      startDate: editingLoan?.startDate ?? '2026-11-01',
    };

    if (editingLoan) {
      updateLoan({ ...payload, id: editingLoan.id, payments: editingLoan.payments });
    } else {
      addLoan(payload);
    }
    setLoanModalOpen(false);
  };

  const extraSavedVsMin = Math.max(
    0,
    Math.round((baselineNoExtra.avalanche.totalInterestPaid - comparison.avalanche.totalInterestPaid) * 100) / 100
  );

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div>
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Liability Acceleration · {db.creditCards.length} cards · {db.loans.length}{' '}
            {db.loans.length === 1 ? 'loan' : 'loans'} · {currency}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            {t('debt.title')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openNewCard}
            className="m3-btn-tonal px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <CreditCardIcon className="w-3.5 h-3.5" />
            {t('debt.addCard')}
          </button>
          <button
            type="button"
            onClick={openNewLoan}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('debt.addLoan')}
          </button>
        </div>
      </div>

      {/* Top Debt KPI Strip */}
      <section aria-label="Debt summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Total Debt Balance</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-2">
            {formatMoney(comparison.totalPrincipal, currency)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-1.5 font-mono tabular-nums">
            {debtInputs.filter((d) => d.balance > 0).length} active accounts
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Weighted Avg APR</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-2">
            {comparison.weightedAvgApr.toFixed(2)}%
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-1.5">
            Balance-weighted annual rate
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Total Monthly Budget</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-2">
            {formatMoney(comparison.totalMinPayment + extraMonthly, currency)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-1.5 font-mono tabular-nums">
            Min {formatMoney(comparison.totalMinPayment, currency)} + Extra {formatMoney(extraMonthly, currency)}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Avalanche Interest Edge</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-2">
            {formatMoney(Math.max(0, comparison.interestSavedByAvalanche), currency)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-1.5 font-mono tabular-nums">
            {comparison.monthsSavedByAvalanche > 0
              ? `${comparison.monthsSavedByAvalanche} mo faster vs. Snowball`
              : 'Saved vs. Debt Snowball'}
          </p>
        </div>
      </section>

      {/* Extra Monthly Payment Accelerator */}
      <section aria-label="Extra monthly payment controls" className="m3-card p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold">
              Extra Monthly Payoff Accelerator
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Apply surplus cash each month above minimums. Freed-up minimums automatically roll into the next target debt.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="extra-monthly-input" className="text-xs font-semibold whitespace-nowrap">
              Extra / month ({currency})
            </label>
            <input
              id="extra-monthly-input"
              type="number"
              min={0}
              step={25}
              value={extraMonthly}
              onChange={(e) => setExtraMonthly(Math.max(0, Number(e.target.value) || 0))}
              className="m3-input w-28 px-3 py-1.5 text-sm font-mono text-right"
            />
            <div className="m3-segmented inline-flex">
              {[0, 150, 300, 500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setExtraMonthly(preset)}
                  className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-full whitespace-nowrap ${
                    extraMonthly === preset
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  +{preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        <input
          aria-label="Extra monthly payoff slider"
          type="range"
          min={0}
          max={2000}
          step={25}
          value={Math.min(2000, extraMonthly)}
          onChange={(e) => setExtraMonthly(Number(e.target.value))}
          className="w-full accent-[var(--md-primary)] cursor-pointer"
        />

        {extraMonthly > 0 && extraSavedVsMin > 0 && (
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Adding {formatMoney(extraMonthly, currency)}/mo saves{' '}
            {formatMoney(extraSavedVsMin, currency)} in interest and cuts{' '}
            {Math.max(0, baselineNoExtra.avalanche.monthsToPayoff - comparison.avalanche.monthsToPayoff)}{' '}
            months off minimum-only payments.
          </p>
        )}
      </section>

      {/* Comparative Analysis: Debt Snowball vs Debt Avalanche */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Debt Snowball Card */}
        <section
          aria-label="Debt Snowball strategy analysis"
          data-testid="snowball-strategy-card"
          className="m3-card p-6 sm:p-7 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Snowflake className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <h2 className="font-display text-lg font-bold">Debt Snowball</h2>
              </div>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-1">
                Targets smallest balance first for rapid early payoffs and behavioral momentum.
              </p>
            </div>
            <span className="text-xs font-semibold text-[var(--md-on-surface-variant)] whitespace-nowrap">
              Smallest Balance First
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-3.5">
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">Debt-Free In</p>
              <p
                data-testid="snowball-months"
                className="font-mono tabular-nums text-base font-bold mt-1"
              >
                {formatMonthsDuration(comparison.snowball.monthsToPayoff)}
              </p>
              <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)]">
                {comparison.snowball.monthsToPayoff} months
              </p>
            </div>
            <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-3.5">
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">Total Interest</p>
              <p
                data-testid="snowball-interest"
                className="font-mono tabular-nums text-base font-bold text-amber-700 dark:text-amber-400 mt-1"
              >
                {formatMoney(comparison.snowball.totalInterestPaid, currency)}
              </p>
            </div>
            <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-3.5">
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">Total Paid</p>
              <p className="font-mono tabular-nums text-base font-bold mt-1">
                {formatMoney(comparison.snowball.totalPaid, currency)}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-2.5">
              Payoff Sequence
            </h3>
            {comparison.snowball.payoffOrder.length === 0 ? (
              <p className="text-xs text-[var(--md-on-surface-variant)]">No active debts to simulate.</p>
            ) : (
              <ol className="divide-y divide-[var(--md-outline-variant)]">
                {comparison.snowball.payoffOrder.map((item, idx) => (
                  <li
                    key={`sb-${item.name}-${idx}`}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold">
                      <span className="font-mono text-[var(--md-on-surface-variant)] mr-2">
                        #{idx + 1}
                      </span>
                      {item.name}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                      Month {item.payoffMonth}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        {/* Debt Avalanche Card */}
        <section
          aria-label="Debt Avalanche strategy analysis"
          data-testid="avalanche-strategy-card"
          className="m3-card p-6 sm:p-7 space-y-5 border-[var(--md-primary)]/40"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[var(--md-primary)]" />
                <h2 className="font-display text-lg font-bold">Debt Avalanche</h2>
              </div>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-1">
                Targets highest APR first to minimize total interest cost across all balances.
              </p>
            </div>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
              {comparison.recommendedStrategy === 'avalanche'
                ? `Saves ${formatMoney(comparison.interestSavedByAvalanche, currency)}`
                : 'Lowest Interest'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-3.5">
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">Debt-Free In</p>
              <p
                data-testid="avalanche-months"
                className="font-mono tabular-nums text-base font-bold mt-1"
              >
                {formatMonthsDuration(comparison.avalanche.monthsToPayoff)}
              </p>
              <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)]">
                {comparison.avalanche.monthsToPayoff} months
              </p>
            </div>
            <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-3.5">
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">Total Interest</p>
              <p
                data-testid="avalanche-interest"
                className="font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-400 mt-1"
              >
                {formatMoney(comparison.avalanche.totalInterestPaid, currency)}
              </p>
            </div>
            <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-3.5">
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">Total Paid</p>
              <p className="font-mono tabular-nums text-base font-bold mt-1">
                {formatMoney(comparison.avalanche.totalPaid, currency)}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-2.5">
              Payoff Sequence
            </h3>
            {comparison.avalanche.payoffOrder.length === 0 ? (
              <p className="text-xs text-[var(--md-on-surface-variant)]">No active debts to simulate.</p>
            ) : (
              <ol className="divide-y divide-[var(--md-outline-variant)]">
                {comparison.avalanche.payoffOrder.map((item, idx) => (
                  <li
                    key={`av-${item.name}-${idx}`}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold">
                      <span className="font-mono text-[var(--md-on-surface-variant)] mr-2">
                        #{idx + 1}
                      </span>
                      {item.name}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                      Month {item.payoffMonth}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      </div>

      {/* Balance Trajectory Chart (Snowball vs Avalanche) */}
      <section aria-label="Payoff trajectory comparison chart" className="m3-card p-6 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-[var(--md-primary)]" />
              <h2 className="font-display text-base font-bold">
                Remaining Debt Balance Trajectory (Snowball vs. Avalanche)
              </h2>
            </div>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Projected combined debt balance month-by-month with {formatMoney(extraMonthly, currency)}/mo extra payment
            </p>
          </div>
        </div>

        {comparison.chartData.length <= 1 ? (
          <div className="h-60 rounded-2xl bg-[var(--md-surface-container-low)] flex items-center justify-center text-sm text-[var(--md-on-surface-variant)]">
            Add at least one loan or credit card with a positive balance to view the payoff trajectory.
          </div>
        ) : (
          <div className="w-full h-72" data-testid="debt-comparison-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                key={`${extraMonthly}-${debtInputs.length}-${comparison.totalPrincipal}`}
                data={comparison.chartData}
                margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
              >
                <defs>
                  <linearGradient id="snowballFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="avalancheFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#006c4c" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#006c4c" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--md-outline-variant)"
                  strokeOpacity={0.7}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--md-on-surface-variant)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--md-outline-variant)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--md-on-surface-variant)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
                  }
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--md-surface-card)',
                    borderColor: 'var(--md-outline-variant)',
                    borderRadius: '18px',
                    color: 'var(--md-on-surface)',
                    fontSize: '12px',
                    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    formatMoney(Number(value ?? 0), currency),
                    String(name ?? ''),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} iconType="circle" iconSize={8} />
                <Area
                  type="monotone"
                  dataKey="snowball"
                  name="Debt Snowball"
                  stroke="#0284c7"
                  strokeWidth={2.25}
                  fill="url(#snowballFill)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="avalanche"
                  name="Debt Avalanche"
                  stroke="#006c4c"
                  strokeWidth={2.25}
                  fill="url(#avalancheFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Loan Amortization Calculator & Debt Plan Overlay */}
      <LoanAmortizationCalculator
        existingDebts={debtInputs}
        existingLoans={db.loans}
        existingPlanExtraMonthly={extraMonthly}
        currency={currency}
      />

      {/* Loans & Credit Cards Inventory */}
      <section aria-label="Loans and credit cards inventory" className="m3-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--md-outline-variant)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold">Loans & Credit Cards</h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Edit balances, APRs, or minimums to recalculate payoff order and interest savings instantly.
            </p>
          </div>
          <div className="m3-segmented inline-flex self-start">
            {(['all', 'cards', 'loans'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setDebtFilter(tab)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full capitalize whitespace-nowrap ${
                  debtFilter === tab
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {tab === 'all' ? 'All Debts' : tab === 'cards' ? 'Credit Cards' : 'Loans'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-low)]">
                <th className="py-3.5 px-5">Account</th>
                <th className="py-3.5 px-4">Type</th>
                <th className="py-3.5 px-4 text-right">Balance</th>
                <th className="py-3.5 px-4 text-right">APR</th>
                <th className="py-3.5 px-4 text-right">Min / Month</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)]">
              {(debtFilter === 'all' || debtFilter === 'cards') &&
                db.creditCards.map((card) => {
                  const minPay = Math.max(25, Math.round(card.balance * 0.03 * 100) / 100);
                  const utilPct =
                    card.creditLimit > 0
                      ? Math.round((card.balance / card.creditLimit) * 1000) / 10
                      : 0;
                  return (
                    <tr key={card.id} className="hover:bg-[var(--md-surface-container-low)]/70">
                      <td className="py-3.5 px-5">
                        <div className="font-semibold flex items-center gap-2">
                          <CreditCardIcon className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                          <span>{card.name}</span>
                        </div>
                        <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 font-mono">
                          {card.issuer} · •••• {card.last4} · {utilPct}% util
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--md-on-surface-variant)] whitespace-nowrap">
                        Credit Card
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatMoney(card.balance, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                        {card.apr.toFixed(2)}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {formatMoney(minPay, currency)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditCard(card)}
                            aria-label={`Edit card ${card.name}`}
                            className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteCreditCard(card.id)}
                            aria-label={`Delete card ${card.name}`}
                            className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {(debtFilter === 'all' || debtFilter === 'loans') &&
                db.loans.map((loan) => (
                  <tr key={loan.id} className="hover:bg-[var(--md-surface-container-low)]/70">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold flex items-center gap-2">
                        <Landmark className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                        <span>{loan.name}</span>
                      </div>
                      <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 font-mono">
                        {loan.lender} · {loan.termMonths} mo term
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[var(--md-on-surface-variant)] whitespace-nowrap">
                      Installment Loan
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatMoney(loan.remainingBalance, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {loan.interestRate.toFixed(2)}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {formatMoney(loan.monthlyPayment, currency)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditLoan(loan)}
                          aria-label={`Edit loan ${loan.name}`}
                          className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteLoan(loan.id)}
                          aria-label={`Delete loan ${loan.name}`}
                          className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

              {db.creditCards.length === 0 && db.loans.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-sm text-[var(--md-on-surface-variant)]"
                  >
                    No loans or credit cards added yet. Use Add Credit Card or Add Loan above to begin.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Credit Card Modal */}
      <Modal
        open={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        title={editingCard ? 'Edit Credit Card' : 'Add Credit Card'}
        subtitle="Minimum payment is modeled at 3% of balance (minimum $25)"
        maxWidth="md"
      >
        <form onSubmit={handleSaveCard} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cc-name" className="block text-xs font-medium mb-1">
                Card Name
              </label>
              <input
                id="cc-name"
                type="text"
                value={ccName}
                onChange={(e) => setCcName(e.target.value)}
                placeholder="e.g. Store Rewards Visa"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cc-issuer" className="block text-xs font-medium mb-1">
                Issuer
              </label>
              <input
                id="cc-issuer"
                type="text"
                value={ccIssuer}
                onChange={(e) => setCcIssuer(e.target.value)}
                placeholder="e.g. Capital One"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="cc-balance" className="block text-xs font-medium mb-1">
                Balance ({currency})
              </label>
              <input
                id="cc-balance"
                type="number"
                step="0.01"
                value={ccBalance}
                onChange={(e) => setCcBalance(e.target.value)}
                placeholder="3500"
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="cc-apr" className="block text-xs font-medium mb-1">
                APR (%)
              </label>
              <input
                id="cc-apr"
                type="number"
                step="0.01"
                value={ccApr}
                onChange={(e) => setCcApr(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="cc-limit" className="block text-xs font-medium mb-1">
                Credit Limit
              </label>
              <input
                id="cc-limit"
                type="number"
                step="100"
                value={ccLimit}
                onChange={(e) => setCcLimit(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cc-last4" className="block text-xs font-medium mb-1">
              Last 4 Digits (optional)
            </label>
            <input
              id="cc-last4"
              type="text"
              maxLength={4}
              value={ccLast4}
              onChange={(e) => setCcLast4(e.target.value)}
              placeholder="4912"
              className="m3-input w-32 px-3 py-2 text-sm font-mono"
            />
          </div>

          {ccError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {ccError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCardModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold">
              {editingCard ? 'Save Card' : 'Add Card'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Loan Modal */}
      <Modal
        open={loanModalOpen}
        onClose={() => setLoanModalOpen(false)}
        title={editingLoan ? 'Edit Loan' : 'Add Installment Loan'}
        subtitle="Track student, auto, or personal loans in the Snowball vs. Avalanche payoff simulation"
        maxWidth="md"
      >
        <form onSubmit={handleSaveLoan} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ln-name" className="block text-xs font-medium mb-1">
                Loan Name
              </label>
              <input
                id="ln-name"
                type="text"
                value={lnName}
                onChange={(e) => setLnName(e.target.value)}
                placeholder="e.g. Graduate Student Loan"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ln-lender" className="block text-xs font-medium mb-1">
                Lender
              </label>
              <input
                id="ln-lender"
                type="text"
                value={lnLender}
                onChange={(e) => setLnLender(e.target.value)}
                placeholder="e.g. SoFi"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ln-balance" className="block text-xs font-medium mb-1">
                Remaining Balance ({currency})
              </label>
              <input
                id="ln-balance"
                type="number"
                step="0.01"
                value={lnBalance}
                onChange={(e) => setLnBalance(e.target.value)}
                placeholder="8500"
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="ln-apr" className="block text-xs font-medium mb-1">
                Interest Rate / APR (%)
              </label>
              <input
                id="ln-apr"
                type="number"
                step="0.01"
                value={lnApr}
                onChange={(e) => setLnApr(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="ln-payment" className="block text-xs font-medium mb-1">
                Min Monthly ({currency})
              </label>
              <input
                id="ln-payment"
                type="number"
                step="0.01"
                value={lnPayment}
                onChange={(e) => setLnPayment(e.target.value)}
                placeholder="220"
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="ln-term" className="block text-xs font-medium mb-1">
                Term (Months)
              </label>
              <input
                id="ln-term"
                type="number"
                min={1}
                value={lnTerm}
                onChange={(e) => setLnTerm(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="ln-orig" className="block text-xs font-medium mb-1">
                Original Principal
              </label>
              <input
                id="ln-orig"
                type="number"
                step="0.01"
                value={lnOriginal}
                onChange={(e) => setLnOriginal(e.target.value)}
                placeholder="Optional"
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          {lnError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {lnError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLoanModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold">
              {editingLoan ? 'Save Loan' : 'Add Loan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
