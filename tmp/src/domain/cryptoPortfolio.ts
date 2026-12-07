import type { CryptoHolding, CryptoMarketQuote } from './types';
export type { CryptoHolding, CryptoMarketQuote };

export interface SupportedCryptoTokenMeta {
  symbol: string;
  name: string;
  coingeckoId: string;
  defaultPriceUsd: number;
  defaultChange24hPct: number;
  accentColor: string;
}

export const SUPPORTED_CRYPTO_TOKENS: SupportedCryptoTokenMeta[] = [
  {
    symbol: 'BTC',
    name: 'Bitcoin',
    coingeckoId: 'bitcoin',
    defaultPriceUsd: 92450.0,
    defaultChange24hPct: 3.42,
    accentColor: '#f59e0b',
  },
  {
    symbol: 'ETH',
    name: 'Ethereum',
    coingeckoId: 'ethereum',
    defaultPriceUsd: 3180.0,
    defaultChange24hPct: 2.15,
    accentColor: '#6366f1',
  },
  {
    symbol: 'SOL',
    name: 'Solana',
    coingeckoId: 'solana',
    defaultPriceUsd: 194.5,
    defaultChange24hPct: 5.68,
    accentColor: '#14b8a6',
  },
  {
    symbol: 'USDC',
    name: 'USD Coin',
    coingeckoId: 'usd-coin',
    defaultPriceUsd: 1.0,
    defaultChange24hPct: 0.01,
    accentColor: '#2563eb',
  },
  {
    symbol: 'AVAX',
    name: 'Avalanche',
    coingeckoId: 'avalanche-2',
    defaultPriceUsd: 38.4,
    defaultChange24hPct: 4.12,
    accentColor: '#ef4444',
  },
  {
    symbol: 'LINK',
    name: 'Chainlink',
    coingeckoId: 'chainlink',
    defaultPriceUsd: 18.75,
    defaultChange24hPct: 1.84,
    accentColor: '#3b82f6',
  },
  {
    symbol: 'DOT',
    name: 'Polkadot',
    coingeckoId: 'polkadot',
    defaultPriceUsd: 7.95,
    defaultChange24hPct: -0.95,
    accentColor: '#ec4899',
  },
  {
    symbol: 'ADA',
    name: 'Cardano',
    coingeckoId: 'cardano',
    defaultPriceUsd: 0.78,
    defaultChange24hPct: 1.25,
    accentColor: '#0284c7',
  },
  {
    symbol: 'XRP',
    name: 'XRP',
    coingeckoId: 'ripple',
    defaultPriceUsd: 1.42,
    defaultChange24hPct: 6.1,
    accentColor: '#0f172a',
  },
];

export function createDefaultCryptoQuotes(timestamp = '2026-04-01T12:00:00.000Z'): Record<string, CryptoMarketQuote> {
  const quotes: Record<string, CryptoMarketQuote> = {};
  for (const token of SUPPORTED_CRYPTO_TOKENS) {
    quotes[token.symbol] = {
      symbol: token.symbol,
      name: token.name,
      coingeckoId: token.coingeckoId,
      priceUsd: token.defaultPriceUsd,
      change24hPct: token.defaultChange24hPct,
      lastUpdated: timestamp,
    };
  }
  return quotes;
}

export function createSeedCryptoHoldings(timestamp = '2026-04-01T12:00:00.000Z'): CryptoHolding[] {
  return [
    {
      id: 'crypto-btc-1',
      symbol: 'BTC',
      name: 'Bitcoin',
      coingeckoId: 'bitcoin',
      amount: 0.35,
      avgBuyPriceUsd: 68500,
      walletLabel: 'Ledger Cold Vault',
      notes: 'Long-term treasury reserve',
      updatedAt: timestamp,
    },
    {
      id: 'crypto-eth-1',
      symbol: 'ETH',
      name: 'Ethereum',
      coingeckoId: 'ethereum',
      amount: 3.8,
      avgBuyPriceUsd: 2650,
      walletLabel: 'Coinbase Prime',
      notes: 'Staked validator position',
      updatedAt: timestamp,
    },
    {
      id: 'crypto-sol-1',
      symbol: 'SOL',
      name: 'Solana',
      coingeckoId: 'solana',
      amount: 42,
      avgBuyPriceUsd: 142,
      walletLabel: 'Phantom Hardware',
      notes: 'Liquid staking allocation',
      updatedAt: timestamp,
    },
  ];
}

export function normalizeCryptoSymbol(symbol: string): string {
  return (symbol || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export function getTokenMetaBySymbol(symbol: string): SupportedCryptoTokenMeta | undefined {
  const norm = normalizeCryptoSymbol(symbol);
  return SUPPORTED_CRYPTO_TOKENS.find((t) => t.symbol === norm);
}

export function normalizeCryptoQuotes(
  rawQuotes?: Record<string, Partial<CryptoMarketQuote>> | null,
  fallbackTimestamp = new Date().toISOString()
): Record<string, CryptoMarketQuote> {
  const base = createDefaultCryptoQuotes(fallbackTimestamp);
  if (!rawQuotes || typeof rawQuotes !== 'object') {
    return base;
  }

  for (const [key, val] of Object.entries(rawQuotes)) {
    if (!val) continue;
    const symbol = normalizeCryptoSymbol(val.symbol || key);
    if (!symbol) continue;
    const meta = getTokenMetaBySymbol(symbol);
    const priceUsd =
      typeof val.priceUsd === 'number' && Number.isFinite(val.priceUsd) && val.priceUsd >= 0
        ? val.priceUsd
        : meta?.defaultPriceUsd ?? 1;
    const change24hPct =
      typeof val.change24hPct === 'number' && Number.isFinite(val.change24hPct)
        ? val.change24hPct
        : meta?.defaultChange24hPct ?? 0;

    base[symbol] = {
      symbol,
      name: val.name?.trim() || meta?.name || symbol,
      coingeckoId: val.coingeckoId || meta?.coingeckoId,
      priceUsd: Number(priceUsd.toFixed(priceUsd < 2 ? 4 : 2)),
      change24hPct: Number(change24hPct.toFixed(2)),
      marketCapUsd: typeof val.marketCapUsd === 'number' ? val.marketCapUsd : undefined,
      lastUpdated: val.lastUpdated || fallbackTimestamp,
    };
  }

  return base;
}

/**
 * Produces a deterministic or gently ticked quote map so live market sync
 * reflects real-time price movements even in offline/sandboxed environments.
 */
export function simulateLiveCryptoQuotesTick(
  currentQuotes: Record<string, CryptoMarketQuote>,
  seedStep = 1,
  timestamp = new Date().toISOString()
): Record<string, CryptoMarketQuote> {
  const normalized = normalizeCryptoQuotes(currentQuotes, timestamp);
  const next: Record<string, CryptoMarketQuote> = {};
  const deltas = [0.0085, 0.011, 0.014, 0.0, 0.0125, -0.0065, 0.009, 0.007, 0.013];
  let idx = 0;

  for (const [symbol, quote] of Object.entries(normalized)) {
    if (symbol === 'USDC' || symbol === 'USDT') {
      next[symbol] = {
        ...quote,
        priceUsd: 1.0,
        change24hPct: 0.01,
        lastUpdated: timestamp,
      };
      idx++;
      continue;
    }

    const baseDelta = deltas[idx % deltas.length];
    const direction = seedStep % 2 === 0 ? -0.6 : 1;
    const pctDelta = baseDelta * direction;
    const rawNextPrice = Math.max(0.0001, quote.priceUsd * (1 + pctDelta));
    const roundedPrice =
      rawNextPrice < 2 ? Number(rawNextPrice.toFixed(4)) : Number(rawNextPrice.toFixed(2));
    const nextChange24h = Number((quote.change24hPct + pctDelta * 100).toFixed(2));

    next[symbol] = {
      ...quote,
      priceUsd: roundedPrice,
      change24hPct: nextChange24h,
      lastUpdated: timestamp,
    };
    idx++;
  }

  return next;
}

export interface EvaluatedCryptoHolding {
  holding: CryptoHolding;
  quote: CryptoMarketQuote;
  priceUsd: number;
  marketValueUsd: number;
  costBasisUsd: number;
  unrealizedPnlUsd: number;
  unrealizedPnlPct: number;
  change24hPct: number;
  change24hValueUsd: number;
  allocationPct: number;
  accentColor: string;
}

export interface CryptoPortfolioSummary {
  holdings: EvaluatedCryptoHolding[];
  totalMarketValueUsd: number;
  totalCostBasisUsd: number;
  totalUnrealizedPnlUsd: number;
  totalUnrealizedPnlPct: number;
  totalChange24hUsd: number;
  totalChange24hPct: number;
  topHoldingSymbol: string | null;
  topMoverSymbol: string | null;
}

const FALLBACK_COLORS = ['#0f766e', '#4f46e5', '#b45309', '#be123c', '#1d4ed8', '#7c3aed'];

export function evaluateCryptoPortfolio(
  holdings: CryptoHolding[] | undefined | null,
  quotesMap: Record<string, CryptoMarketQuote> | undefined | null
): CryptoPortfolioSummary {
  const safeHoldings = Array.isArray(holdings) ? holdings : [];
  const quotes = normalizeCryptoQuotes(quotesMap);

  const preliminary = safeHoldings.map((holding, index) => {
    const symbol = normalizeCryptoSymbol(holding.symbol);
    const meta = getTokenMetaBySymbol(symbol);
    const quote: CryptoMarketQuote = quotes[symbol] ?? {
      symbol,
      name: holding.name || meta?.name || symbol,
      coingeckoId: holding.coingeckoId || meta?.coingeckoId,
      priceUsd: holding.avgBuyPriceUsd > 0 ? holding.avgBuyPriceUsd : meta?.defaultPriceUsd ?? 1,
      change24hPct: meta?.defaultChange24hPct ?? 0,
      lastUpdated: holding.updatedAt || new Date().toISOString(),
    };

    const amount = Math.max(0, Number(holding.amount) || 0);
    const avgBuyPriceUsd = Math.max(0, Number(holding.avgBuyPriceUsd) || 0);
    const priceUsd = Math.max(0, Number(quote.priceUsd) || 0);

    const marketValueUsd = Number((amount * priceUsd).toFixed(2));
    const costBasisUsd = Number((amount * avgBuyPriceUsd).toFixed(2));
    const unrealizedPnlUsd = Number((marketValueUsd - costBasisUsd).toFixed(2));
    const unrealizedPnlPct =
      costBasisUsd > 0 ? Number(((unrealizedPnlUsd / costBasisUsd) * 100).toFixed(2)) : 0;

    const change24hPct = Number((quote.change24hPct || 0).toFixed(2));
    // Approximate 24h USD change from current market value & 24h percentage change
    const prevValueUsd =
      change24hPct > -99 ? marketValueUsd / (1 + change24hPct / 100) : marketValueUsd;
    const change24hValueUsd = Number((marketValueUsd - prevValueUsd).toFixed(2));

    const accentColor = meta?.accentColor || FALLBACK_COLORS[index % FALLBACK_COLORS.length];

    return {
      holding: {
        ...holding,
        symbol,
        name: holding.name || quote.name || symbol,
        amount,
        avgBuyPriceUsd,
      },
      quote,
      priceUsd,
      marketValueUsd,
      costBasisUsd,
      unrealizedPnlUsd,
      unrealizedPnlPct,
      change24hPct,
      change24hValueUsd,
      allocationPct: 0,
      accentColor,
    };
  });

  const totalMarketValueUsd = Number(
    preliminary.reduce((sum, item) => sum + item.marketValueUsd, 0).toFixed(2)
  );
  const totalCostBasisUsd = Number(
    preliminary.reduce((sum, item) => sum + item.costBasisUsd, 0).toFixed(2)
  );
  const totalUnrealizedPnlUsd = Number((totalMarketValueUsd - totalCostBasisUsd).toFixed(2));
  const totalUnrealizedPnlPct =
    totalCostBasisUsd > 0
      ? Number(((totalUnrealizedPnlUsd / totalCostBasisUsd) * 100).toFixed(2))
      : 0;
  const totalChange24hUsd = Number(
    preliminary.reduce((sum, item) => sum + item.change24hValueUsd, 0).toFixed(2)
  );
  const prevPortfolioUsd = totalMarketValueUsd - totalChange24hUsd;
  const totalChange24hPct =
    prevPortfolioUsd > 0
      ? Number(((totalChange24hUsd / prevPortfolioUsd) * 100).toFixed(2))
      : 0;

  const evaluatedHoldings: EvaluatedCryptoHolding[] = preliminary
    .map((item) => ({
      ...item,
      allocationPct:
        totalMarketValueUsd > 0
          ? Number(((item.marketValueUsd / totalMarketValueUsd) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.marketValueUsd - a.marketValueUsd);

  const topHoldingSymbol = evaluatedHoldings.length > 0 ? evaluatedHoldings[0].holding.symbol : null;
  const topMover =
    evaluatedHoldings.length > 0
      ? [...evaluatedHoldings].sort((a, b) => Math.abs(b.change24hPct) - Math.abs(a.change24hPct))[0]
      : null;

  return {
    holdings: evaluatedHoldings,
    totalMarketValueUsd,
    totalCostBasisUsd,
    totalUnrealizedPnlUsd,
    totalUnrealizedPnlPct,
    totalChange24hUsd,
    totalChange24hPct,
    topHoldingSymbol,
    topMoverSymbol: topMover ? topMover.holding.symbol : null,
  };
}

export interface IntegratedWealthBreakdown {
  liquidCash: number;
  savingsReserves: number;
  traditionalInvestments: number;
  cryptoAssets: number;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  cryptoShareOfAssetsPct: number;
  cryptoShareOfNetWorthPct: number;
}

export function calculateIntegratedWealthBreakdown(params: {
  liquidCash: number;
  savingsReserves: number;
  traditionalInvestments: number;
  cryptoAssets: number;
  totalLiabilities: number;
}): IntegratedWealthBreakdown {
  const liquidCash = Math.max(0, Number(params.liquidCash) || 0);
  const savingsReserves = Math.max(0, Number(params.savingsReserves) || 0);
  const traditionalInvestments = Math.max(0, Number(params.traditionalInvestments) || 0);
  const cryptoAssets = Math.max(0, Number(params.cryptoAssets) || 0);
  const totalLiabilities = Math.max(0, Number(params.totalLiabilities) || 0);

  const totalAssets = Number(
    (liquidCash + savingsReserves + traditionalInvestments + cryptoAssets).toFixed(2)
  );
  const netWorth = Number((totalAssets - totalLiabilities).toFixed(2));
  const cryptoShareOfAssetsPct =
    totalAssets > 0 ? Number(((cryptoAssets / totalAssets) * 100).toFixed(1)) : 0;
  const cryptoShareOfNetWorthPct =
    netWorth > 0 ? Number(((cryptoAssets / netWorth) * 100).toFixed(1)) : 0;

  return {
    liquidCash,
    savingsReserves,
    traditionalInvestments,
    cryptoAssets,
    totalAssets,
    totalLiabilities,
    netWorth,
    cryptoShareOfAssetsPct,
    cryptoShareOfNetWorthPct,
  };
}
