import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_CRYPTO_TOKENS,
  calculateIntegratedWealthBreakdown,
  createDefaultCryptoQuotes,
  createSeedCryptoHoldings,
  evaluateCryptoPortfolio,
  normalizeCryptoQuotes,
  simulateLiveCryptoQuotesTick,
} from './cryptoPortfolio';
import {
  SNAP_SAMPLE_RECEIPTS,
  parseReceiptTextLocally,
} from './receiptOcr';
import { useBudgetStore } from '../store/useBudgetStore';

describe('Cryptocurrency Portfolio Tracker & Wealth Integration', () => {
  it('evaluates portfolio market value, cost basis, unrealized P&L, and allocation weights', () => {
    const holdings = createSeedCryptoHoldings('2026-11-23T12:00:00.000Z');
    const quotes = createDefaultCryptoQuotes('2026-11-23T12:00:00.000Z');

    const summary = evaluateCryptoPortfolio(holdings, quotes);

    // BTC: 0.35 * 92450 = 32357.50
    // ETH: 3.8 * 3180 = 12084.00
    // SOL: 42 * 194.5 = 8169.00
    // Total = 52610.50
    assert.equal(summary.totalMarketValueUsd, 52610.5);
    assert.equal(summary.holdings.length, 3);
    assert.equal(summary.topHoldingSymbol, 'BTC');
    assert.ok(summary.totalUnrealizedPnlUsd > 0);

    const allocationSum = summary.holdings.reduce((sum, h) => sum + h.allocationPct, 0);
    assert.ok(Math.abs(allocationSum - 100) <= 0.2);
  });

  it('supports custom token tickers and live market quote tick simulation', () => {
    const baseQuotes = createDefaultCryptoQuotes('2026-11-23T12:00:00.000Z');
    const ticked = simulateLiveCryptoQuotesTick(baseQuotes, 1, '2026-11-23T12:05:00.000Z');

    assert.notEqual(ticked.BTC.priceUsd, baseQuotes.BTC.priceUsd);
    assert.equal(ticked.USDC.priceUsd, 1.0);

    const customQuotes = normalizeCryptoQuotes({
      ...ticked,
      SUI: {
        symbol: 'SUI',
        name: 'Sui Network',
        priceUsd: 3.45,
        change24hPct: 8.2,
      },
    });
    assert.equal(customQuotes.SUI.priceUsd, 3.45);
    assert.equal(SUPPORTED_CRYPTO_TOKENS.length >= 8, true);
  });

  it('integrates crypto valuation into total wealth and net worth breakdown', () => {
    const breakdown = calculateIntegratedWealthBreakdown({
      liquidCash: 25000,
      savingsReserves: 15000,
      traditionalInvestments: 60000,
      cryptoAssets: 50000,
      totalLiabilities: 20000,
    });

    assert.equal(breakdown.totalAssets, 150000);
    assert.equal(breakdown.netWorth, 130000);
    assert.equal(breakdown.cryptoShareOfAssetsPct, 33.3);
    assert.equal(breakdown.cryptoShareOfNetWorthPct, 38.5);
  });
});

describe('Snap & Scan Camera Viewfinder & OCR Extraction', () => {
  it('extracts vendor, date, total amount, and tax from all Snap & Scan camera receipt presets', () => {
    const state = useBudgetStore.getState();
    for (const preset of SNAP_SAMPLE_RECEIPTS) {
      const extracted = parseReceiptTextLocally({
        rawText: preset.rawText,
        categories: state.db.categories,
        transactions: state.db.transactions,
        learningRules: state.categoryLearningRules,
        defaultCurrency: 'USD',
        fallbackDate: '2026-11-23',
      });

      assert.ok(extracted, `Expected extraction result for ${preset.id}`);
      assert.equal(
        extracted.vendor.toLowerCase(),
        preset.vendor.toLowerCase(),
        `Vendor mismatch for ${preset.id}`
      );
      assert.equal(extracted.amount, preset.amount, `Amount mismatch for ${preset.id}`);
      assert.equal(extracted.taxAmount, preset.taxAmount, `Tax mismatch for ${preset.id}`);
      assert.ok(extracted.categoryId.length > 0);
    }
  });
});

describe('useBudgetStore Cryptocurrency & Snap & Scan Actions', () => {
  beforeEach(() => {
    useBudgetStore.getState().factoryReset(true);
  });

  it('allows defining custom holding amounts, adding new tokens, and syncing live market prices', async () => {
    const store = useBudgetStore.getState();
    assert.equal(store.cryptoHoldings.length, 3);

    const btcHolding = store.cryptoHoldings.find((h) => h.symbol === 'BTC');
    assert.ok(btcHolding);

    // Update custom holding amount for BTC from 0.35 to 0.75
    store.updateCryptoHoldingAmount(btcHolding.id, 0.75);
    const updatedBtc = useBudgetStore
      .getState()
      .cryptoHoldings.find((h) => h.id === btcHolding.id);
    assert.equal(updatedBtc?.amount, 0.75);

    // Add a new token holding (AVAX) with custom amount 50
    const avaxId = store.addCryptoHolding(
      {
        symbol: 'AVAX',
        name: 'Avalanche',
        amount: 50,
        avgBuyPriceUsd: 32.0,
        walletLabel: 'Core Hardware Wallet',
      },
      40.0
    );
    assert.ok(avaxId);
    const afterAdd = useBudgetStore.getState();
    assert.equal(afterAdd.cryptoHoldings.length, 4);
    assert.equal(afterAdd.cryptoQuotes.AVAX.priceUsd, 40.0);

    // Sync live market prices
    const syncRes = await afterAdd.syncCryptoMarketPrices({ simulateTick: true });
    assert.equal(syncRes.ok, true);
    assert.ok(syncRes.updatedAt.length > 0);

    // Delete added holding
    useBudgetStore.getState().deleteCryptoHolding(avaxId);
    assert.equal(useBudgetStore.getState().cryptoHoldings.length, 3);
  });
});
