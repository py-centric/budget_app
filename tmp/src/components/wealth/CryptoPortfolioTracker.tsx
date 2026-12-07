import React, { useEffect, useMemo, useState } from 'react';
import {
  Coins,
  RefreshCw,
  Plus,
  TrendingUp,
  TrendingDown,
  Edit3,
  Trash2,
  Check,
  Wallet,
} from 'lucide-react';
import { useBudgetStore } from '../../store/useBudgetStore';
import type { CryptoHolding } from '../../domain/types';
import {
  SUPPORTED_CRYPTO_TOKENS,
  calculateIntegratedWealthBreakdown,
  evaluateCryptoPortfolio,
  getTokenMetaBySymbol,
  normalizeCryptoSymbol,
} from '../../domain/cryptoPortfolio';
import {
  calculateAccountBalance,
  convertDisplayValue,
  formatMoney,
  resolveDisplayCurrency,
} from '../../domain/financeEngine';
import { Modal } from '../Modal';

export function CryptoPortfolioTracker() {
  const {
    db,
    settings,
    cryptoHoldings,
    cryptoQuotes,
    addCryptoHolding,
    updateCryptoHolding,
    updateCryptoHoldingAmount,
    deleteCryptoHolding,
    syncCryptoMarketPrices,
  } = useBudgetStore();

  const activeBudget =
    db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const baseCurrency = activeBudget?.currency ?? settings.currency;
  const displayCurrency = resolveDisplayCurrency(settings, activeBudget);

  const toUsdScale = useCallbackScaleToDisplay(displayCurrency, settings);

  const [syncing, setSyncing] = useState(false);
  const [syncStatusBanner, setSyncStatusBanner] = useState<string | null>(null);

  // Inline custom holding amount drafts keyed by holding.id
  const [inlineAmounts, setInlineAmounts] = useState<Record<string, string>>({});

  // Add / Edit Holding Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<CryptoHolding | null>(null);
  const [selectedPresetSymbol, setSelectedPresetSymbol] = useState<string>('BTC');
  const [customSymbolInput, setCustomSymbolInput] = useState<string>('');
  const [customNameInput, setCustomNameInput] = useState<string>('');
  const [holdingAmountInput, setHoldingAmountInput] = useState<string>('1');
  const [avgBuyPriceInput, setAvgBuyPriceInput] = useState<string>('92450');
  const [customMarketPriceInput, setCustomMarketPriceInput] = useState<string>('');
  const [walletLabelInput, setWalletLabelInput] = useState<string>('Ledger Cold Vault');
  const [notesInput, setNotesInput] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Sync inline input drafts whenever holdings change
  useEffect(() => {
    const nextDrafts: Record<string, string> = {};
    for (const h of cryptoHoldings) {
      nextDrafts[h.id] = String(h.amount);
    }
    setInlineAmounts(nextDrafts);
  }, [cryptoHoldings]);

  const portfolio = useMemo(
    () => evaluateCryptoPortfolio(cryptoHoldings, cryptoQuotes),
    [cryptoHoldings, cryptoQuotes]
  );

  // Compute integrated wealth breakdown in displayCurrency
  const wealthBreakdown = useMemo(() => {
    const liquidCash = db.accounts.reduce(
      (sum, acc) =>
        sum +
        convertDisplayValue(
          Math.max(0, calculateAccountBalance(acc, db.transactions, db.transfers)),
          acc.currency,
          settings,
          displayCurrency
        ),
      0
    );
    const savingsReserves = db.savingsGoals.reduce(
      (sum, g) =>
        sum + convertDisplayValue(g.currentAmount, baseCurrency, settings, displayCurrency),
      0
    );
    const traditionalInvestments = (db.investments ?? []).reduce(
      (sum, inv) =>
        sum + convertDisplayValue(inv.currentValue, baseCurrency, settings, displayCurrency),
      0
    );
    const cryptoAssets = convertDisplayValue(
      portfolio.totalMarketValueUsd,
      'USD',
      settings,
      displayCurrency
    );
    const cardDebt = db.creditCards.reduce(
      (sum, c) =>
        sum + convertDisplayValue(c.balance, baseCurrency, settings, displayCurrency),
      0
    );
    const loanDebt = db.loans.reduce(
      (sum, l) =>
        sum + convertDisplayValue(l.remainingBalance, baseCurrency, settings, displayCurrency),
      0
    );

    return calculateIntegratedWealthBreakdown({
      liquidCash,
      savingsReserves,
      traditionalInvestments,
      cryptoAssets,
      totalLiabilities: cardDebt + loanDebt,
    });
  }, [
    db.accounts,
    db.transactions,
    db.transfers,
    db.savingsGoals,
    db.investments,
    db.creditCards,
    db.loans,
    portfolio.totalMarketValueUsd,
    settings,
    baseCurrency,
    displayCurrency,
  ]);

  const formatUsdInDisplay = (usdAmount: number): string => {
    const converted = convertDisplayValue(usdAmount, 'USD', settings, displayCurrency);
    return formatMoney(converted, displayCurrency);
  };

  const handleSyncLivePrices = async () => {
    setSyncing(true);
    setSyncStatusBanner(null);
    try {
      const result = await syncCryptoMarketPrices({ simulateTick: true });
      const timeLabel = new Date(result.updatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setSyncStatusBanner(
        `Synced real-time market prices at ${timeLabel} · Wealth module & Net Worth updated.`
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleInlineAmountCommit = (holding: CryptoHolding) => {
    const raw = inlineAmounts[holding.id];
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    updateCryptoHoldingAmount(holding.id, parsed);
    setSyncStatusBanner(
      `Updated ${holding.symbol} holding amount to ${parsed} ${holding.symbol} · Synced to Net Worth.`
    );
  };

  const openAddModal = () => {
    setEditingHolding(null);
    const defaultToken = SUPPORTED_CRYPTO_TOKENS[4]; // AVAX default suggestion when BTC/ETH/SOL already seeded
    setSelectedPresetSymbol(defaultToken.symbol);
    setCustomSymbolInput('');
    setCustomNameInput('');
    setHoldingAmountInput('25');
    const liveQuotePrice =
      cryptoQuotes[defaultToken.symbol]?.priceUsd ?? defaultToken.defaultPriceUsd;
    setAvgBuyPriceInput(String(liveQuotePrice));
    setCustomMarketPriceInput(String(liveQuotePrice));
    setWalletLabelInput('Self-Custody Hardware Vault');
    setNotesInput('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (holding: CryptoHolding) => {
    setEditingHolding(holding);
    const isKnown = SUPPORTED_CRYPTO_TOKENS.some((t) => t.symbol === holding.symbol);
    setSelectedPresetSymbol(isKnown ? holding.symbol : 'CUSTOM');
    setCustomSymbolInput(isKnown ? '' : holding.symbol);
    setCustomNameInput(isKnown ? '' : holding.name);
    setHoldingAmountInput(String(holding.amount));
    setAvgBuyPriceInput(String(holding.avgBuyPriceUsd));
    const currentLivePrice =
      cryptoQuotes[holding.symbol]?.priceUsd ?? holding.avgBuyPriceUsd;
    setCustomMarketPriceInput(String(currentLivePrice));
    setWalletLabelInput(holding.walletLabel ?? 'Primary Vault');
    setNotesInput(holding.notes ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const handlePresetSelectionChange = (nextSymbol: string) => {
    setSelectedPresetSymbol(nextSymbol);
    if (nextSymbol !== 'CUSTOM') {
      const meta = getTokenMetaBySymbol(nextSymbol);
      const quotePrice = cryptoQuotes[nextSymbol]?.priceUsd ?? meta?.defaultPriceUsd ?? 100;
      setAvgBuyPriceInput(String(quotePrice));
      setCustomMarketPriceInput(String(quotePrice));
    }
  };

  const handleSaveHolding = (e: React.FormEvent) => {
    e.preventDefault();
    const isCustom = selectedPresetSymbol === 'CUSTOM';
    const resolvedSymbol = normalizeCryptoSymbol(
      isCustom ? customSymbolInput : selectedPresetSymbol
    );
    if (!resolvedSymbol) {
      setFormError('Enter a valid token ticker symbol (e.g. BTC, ETH, AVAX).');
      return;
    }

    const meta = getTokenMetaBySymbol(resolvedSymbol);
    const resolvedName = isCustom
      ? customNameInput.trim() || meta?.name || resolvedSymbol
      : meta?.name || resolvedSymbol;

    const amount = Number(holdingAmountInput);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Enter a valid positive holding amount.');
      return;
    }

    const avgBuyPriceUsd = Math.max(0, Number(avgBuyPriceInput) || 0);
    const customPrice = Number(customMarketPriceInput);
    const validCustomPrice =
      Number.isFinite(customPrice) && customPrice > 0 ? customPrice : undefined;

    if (editingHolding) {
      updateCryptoHolding(
        {
          ...editingHolding,
          symbol: resolvedSymbol,
          name: resolvedName,
          coingeckoId: meta?.coingeckoId,
          amount,
          avgBuyPriceUsd,
          walletLabel: walletLabelInput.trim() || 'Primary Vault',
          notes: notesInput.trim() || undefined,
        },
        validCustomPrice
      );
      setSyncStatusBanner(
        `Updated ${resolvedSymbol} position (${amount} ${resolvedSymbol}) · Wealth module synced.`
      );
    } else {
      addCryptoHolding(
        {
          symbol: resolvedSymbol,
          name: resolvedName,
          coingeckoId: meta?.coingeckoId,
          amount,
          avgBuyPriceUsd,
          walletLabel: walletLabelInput.trim() || 'Primary Vault',
          notes: notesInput.trim() || undefined,
        },
        validCustomPrice
      );
      setSyncStatusBanner(
        `Added ${amount} ${resolvedSymbol} (${resolvedName}) to Crypto Portfolio & Wealth Tracker.`
      );
    }

    setModalOpen(false);
  };

  const totalPnlPositive = portfolio.totalUnrealizedPnlUsd >= 0;
  const change24hPositive = portfolio.totalChange24hUsd >= 0;

  return (
    <section
      data-testid="crypto-portfolio-tracker"
      className="m3-card p-5 sm:p-6 space-y-5"
      aria-label="Cryptocurrency Portfolio Tracker"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--md-outline-variant)] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Coins className="w-5 h-5 text-[var(--md-primary)] shrink-0" />
            <h2 className="font-display text-lg font-bold tracking-tight">
              Cryptocurrency Portfolio &amp; Wealth Tracker
            </h2>
            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
              · {db.cryptoPricesSource === 'live' ? 'Live Market Feed' : 'Synced Market Quotes'}
            </span>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)]">
            Real-time token prices sync directly to your Total Assets ({formatMoney(wealthBreakdown.totalAssets, displayCurrency)}) and Net Worth ({formatMoney(wealthBreakdown.netWorth, displayCurrency)}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="sync-crypto-prices-btn"
            disabled={syncing}
            onClick={() => void handleSyncLivePrices()}
            className="m3-btn-tonal px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing Prices…' : 'Sync Live Prices'}
          </button>
          <button
            type="button"
            data-testid="add-crypto-holding-btn"
            onClick={openAddModal}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Token Holding
          </button>
        </div>
      </div>

      {syncStatusBanner && (
        <div
          role="status"
          data-testid="crypto-sync-banner"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-emerald-950 dark:text-emerald-200"
        >
          <span>{syncStatusBanner}</span>
          <button
            type="button"
            onClick={() => setSyncStatusBanner(null)}
            className="text-[11px] font-semibold underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Total Crypto Value
          </span>
          <p
            data-testid="crypto-total-value"
            className="font-mono tabular-nums text-xl font-bold tracking-tight"
          >
            {formatUsdInDisplay(portfolio.totalMarketValueUsd)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            {wealthBreakdown.cryptoShareOfAssetsPct}% of Total Assets ·{' '}
            {wealthBreakdown.cryptoShareOfNetWorthPct}% of Net Worth
          </p>
        </div>

        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Aggregate Cost Basis
          </span>
          <p
            data-testid="crypto-cost-basis"
            className="font-mono tabular-nums text-xl font-bold tracking-tight"
          >
            {formatUsdInDisplay(portfolio.totalCostBasisUsd)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            {portfolio.holdings.length} active token{' '}
            {portfolio.holdings.length === 1 ? 'position' : 'positions'}
          </p>
        </div>

        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Unrealized P&amp;L
          </span>
          <p
            data-testid="crypto-unrealized-pnl"
            className={`font-mono tabular-nums text-xl font-bold tracking-tight inline-flex items-center gap-1 ${
              totalPnlPositive
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {totalPnlPositive ? (
              <TrendingUp className="w-4 h-4 shrink-0" />
            ) : (
              <TrendingDown className="w-4 h-4 shrink-0" />
            )}
            {totalPnlPositive ? '+' : ''}
            {formatUsdInDisplay(portfolio.totalUnrealizedPnlUsd)}
          </p>
          <p
            className={`text-[11px] font-mono tabular-nums ${
              totalPnlPositive
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {totalPnlPositive ? '+' : ''}
            {portfolio.totalUnrealizedPnlPct.toFixed(2)}% vs cost basis
          </p>
        </div>

        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            24h Portfolio Change
          </span>
          <p
            data-testid="crypto-24h-change"
            className={`font-mono tabular-nums text-xl font-bold tracking-tight inline-flex items-center gap-1 ${
              change24hPositive
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {change24hPositive ? '+' : ''}
            {formatUsdInDisplay(portfolio.totalChange24hUsd)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            {change24hPositive ? '+' : ''}
            {portfolio.totalChange24hPct.toFixed(2)}% (24h)
            {portfolio.topMoverSymbol ? ` · Top mover: ${portfolio.topMoverSymbol}` : ''}
          </p>
        </div>
      </div>

      {/* Token Allocation Distribution Bar */}
      {portfolio.holdings.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--md-on-surface-variant)]">
              Crypto Asset Allocation
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              {portfolio.holdings.map((item) => (
                <span key={item.holding.id} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: item.accentColor }}
                  />
                  <strong className="text-[var(--md-on-surface)]">{item.holding.symbol}</strong>
                  <span className="text-[var(--md-on-surface-variant)]">
                    {item.allocationPct.toFixed(1)}%
                  </span>
                </span>
              ))}
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[var(--md-surface-container)] overflow-hidden flex">
            {portfolio.holdings.map((item) => (
              <div
                key={item.holding.id}
                style={{
                  width: `${Math.max(2, item.allocationPct)}%`,
                  backgroundColor: item.accentColor,
                }}
                title={`${item.holding.symbol}: ${item.allocationPct}%`}
                className="h-full transition-all duration-300"
              />
            ))}
          </div>
        </div>
      )}

      {/* Holdings & Custom Amount Table */}
      {portfolio.holdings.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-[var(--md-outline-variant)] p-8 text-center space-y-3">
          <Wallet className="w-7 h-7 mx-auto text-[var(--md-on-surface-variant)]" />
          <div className="space-y-1">
            <p className="text-sm font-semibold">No Cryptocurrency Holdings Configured</p>
            <p className="text-xs text-[var(--md-on-surface-variant)]">
              Add token holdings (BTC, ETH, SOL, USDC, AVAX, or custom tokens) to sync live market valuations with your wealth tracker.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add First Token Holding
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table
            data-testid="crypto-holdings-table"
            className="w-full text-left border-collapse"
          >
            <thead>
              <tr className="border-b border-[var(--md-outline-variant)] text-[11px] font-semibold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                <th className="py-2.5 pr-3">Token &amp; Custody</th>
                <th className="py-2.5 px-3 text-right">Live Price (24h)</th>
                <th className="py-2.5 px-3">Custom Holding Amount</th>
                <th className="py-2.5 px-3 text-right">Market Value</th>
                <th className="py-2.5 px-3 text-right">Unrealized P&amp;L</th>
                <th className="py-2.5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)] text-sm">
              {portfolio.holdings.map((item) => {
                const { holding } = item;
                const draftVal = inlineAmounts[holding.id] ?? String(holding.amount);
                const isDirty =
                  Number.isFinite(Number(draftVal)) && Number(draftVal) !== holding.amount;
                const rowPnlPositive = item.unrealizedPnlUsd >= 0;
                const row24hPositive = item.change24hPct >= 0;

                return (
                  <tr
                    key={holding.id}
                    data-testid={`crypto-row-${holding.symbol}`}
                    className="hover:bg-[var(--md-surface-container-low)] transition-colors"
                  >
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-8 rounded-sm shrink-0"
                          style={{ backgroundColor: item.accentColor }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-sm">
                              {holding.symbol}
                            </span>
                            <span className="text-xs text-[var(--md-on-surface-variant)] truncate">
                              {holding.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--md-on-surface-variant)] truncate">
                            {holding.walletLabel || 'Self-Custody Vault'}
                            {holding.notes ? ` · ${holding.notes}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold">
                        {formatMoney(item.priceUsd * toUsdScale, displayCurrency)}
                      </div>
                      <div
                        className={`text-[11px] ${
                          row24hPositive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {row24hPositive ? '+' : ''}
                        {item.change24hPct.toFixed(2)}%
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 max-w-[200px]">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          aria-label={`${holding.symbol} holding amount`}
                          data-testid={`crypto-amount-input-${holding.symbol}`}
                          value={draftVal}
                          onChange={(e) =>
                            setInlineAmounts((prev) => ({
                              ...prev,
                              [holding.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleInlineAmountCommit(holding);
                            }
                          }}
                          className="m3-input w-28 px-2.5 py-1 text-xs font-mono tabular-nums"
                        />
                        <span className="text-xs font-mono text-[var(--md-on-surface-variant)]">
                          {holding.symbol}
                        </span>
                        <button
                          type="button"
                          data-testid={`crypto-amount-save-${holding.symbol}`}
                          onClick={() => handleInlineAmountCommit(holding)}
                          title={`Update ${holding.symbol} amount`}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                            isDirty
                              ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                              : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          Apply
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div
                        data-testid={`crypto-value-${holding.symbol}`}
                        className="font-bold"
                      >
                        {formatUsdInDisplay(item.marketValueUsd)}
                      </div>
                      <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                        {item.allocationPct.toFixed(1)}% of crypto
                      </div>
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div
                        className={`font-semibold ${
                          rowPnlPositive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {rowPnlPositive ? '+' : ''}
                        {formatUsdInDisplay(item.unrealizedPnlUsd)}
                      </div>
                      <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                        {rowPnlPositive ? '+' : ''}
                        {item.unrealizedPnlPct.toFixed(2)}% · Avg{' '}
                        {formatUsdInDisplay(holding.avgBuyPriceUsd)}
                      </div>
                    </td>

                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(holding)}
                          aria-label={`Edit ${holding.symbol} holding`}
                          className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          data-testid={`crypto-delete-${holding.symbol}`}
                          onClick={() => deleteCryptoHolding(holding.id)}
                          aria-label={`Delete ${holding.symbol} holding`}
                          className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Crypto Holding Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingHolding
            ? `Edit ${editingHolding.symbol} Position`
            : 'Add Cryptocurrency Token Holding'
        }
        subtitle="Define custom token holding quantity, cost basis, and custody location for live wealth tracking"
        maxWidth="md"
      >
        <form onSubmit={handleSaveHolding} className="space-y-4">
          <div>
            <label htmlFor="crypto-token-select" className="block text-xs font-medium mb-1">
              Select Token or Custom Symbol
            </label>
            <select
              id="crypto-token-select"
              data-testid="crypto-modal-token-select"
              value={selectedPresetSymbol}
              onChange={(e) => handlePresetSelectionChange(e.target.value)}
              className="m3-input w-full px-3.5 py-2 text-sm"
            >
              {SUPPORTED_CRYPTO_TOKENS.map((t) => {
                const livePrice = cryptoQuotes[t.symbol]?.priceUsd ?? t.defaultPriceUsd;
                return (
                  <option key={t.symbol} value={t.symbol}>
                    {t.symbol} -- {t.name} (${livePrice.toLocaleString()})
                  </option>
                );
              })}
              <option value="CUSTOM">Custom Token Ticker…</option>
            </select>
          </div>

          {selectedPresetSymbol === 'CUSTOM' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="crypto-custom-symbol" className="block text-xs font-medium mb-1">
                  Ticker Symbol
                </label>
                <input
                  id="crypto-custom-symbol"
                  data-testid="crypto-custom-symbol-input"
                  type="text"
                  value={customSymbolInput}
                  onChange={(e) => setCustomSymbolInput(e.target.value.toUpperCase())}
                  placeholder="e.g. SUI, NEAR, ARB"
                  className="m3-input w-full px-3.5 py-2 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label htmlFor="crypto-custom-name" className="block text-xs font-medium mb-1">
                  Token Name
                </label>
                <input
                  id="crypto-custom-name"
                  data-testid="crypto-custom-name-input"
                  type="text"
                  value={customNameInput}
                  onChange={(e) => setCustomNameInput(e.target.value)}
                  placeholder="e.g. Sui Network"
                  className="m3-input w-full px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="crypto-holding-amount" className="block text-xs font-medium mb-1">
                Holding Amount (Tokens)
              </label>
              <input
                id="crypto-holding-amount"
                data-testid="crypto-modal-amount-input"
                type="number"
                step="any"
                min="0.000001"
                value={holdingAmountInput}
                onChange={(e) => setHoldingAmountInput(e.target.value)}
                placeholder="e.g. 1.5"
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="crypto-avg-buy" className="block text-xs font-medium mb-1">
                Avg Buy Price (USD)
              </label>
              <input
                id="crypto-avg-buy"
                data-testid="crypto-modal-avg-buy-input"
                type="number"
                step="any"
                min="0"
                value={avgBuyPriceInput}
                onChange={(e) => setAvgBuyPriceInput(e.target.value)}
                placeholder="e.g. 68500"
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="crypto-wallet-label" className="block text-xs font-medium mb-1">
                Wallet / Custody Label
              </label>
              <input
                id="crypto-wallet-label"
                data-testid="crypto-modal-wallet-input"
                type="text"
                value={walletLabelInput}
                onChange={(e) => setWalletLabelInput(e.target.value)}
                placeholder="e.g. Ledger Cold Vault"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="crypto-market-price" className="block text-xs font-medium mb-1">
                Market Price Override (USD)
              </label>
              <input
                id="crypto-market-price"
                data-testid="crypto-modal-price-input"
                type="number"
                step="any"
                min="0"
                value={customMarketPriceInput}
                onChange={(e) => setCustomMarketPriceInput(e.target.value)}
                placeholder="Live quote price"
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="crypto-notes" className="block text-xs font-medium mb-1">
              Notes (Optional)
            </label>
            <input
              id="crypto-notes"
              type="text"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="e.g. Cold storage or staking validator details"
              className="m3-input w-full px-3.5 py-2 text-xs"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="crypto-modal-save-btn"
              className="m3-btn-filled px-5 py-2 text-xs font-semibold"
            >
              {editingHolding ? 'Save Position' : 'Add to Portfolio'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function useCallbackScaleToDisplay(
  displayCurrency: string,
  settings: ReturnType<typeof useBudgetStore.getState>['settings']
): number {
  return useMemo(
    () => convertDisplayValue(1, 'USD', settings, displayCurrency),
    [displayCurrency, settings]
  );
}
