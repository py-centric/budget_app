import type {
  Category,
  CategoryLearningEntry,
  Transaction,
  TransactionType,
} from './types';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'from',
  'with',
  'payment',
  'purchase',
  'pos',
  'debit',
  'credit',
  'card',
  'ach',
  'wire',
  'transfer',
  'bill',
  'fee',
  'monthly',
  'annual',
  'weekly',
  'order',
  'inc',
  'llc',
  'ltd',
  'corp',
  'co',
  'usa',
  'store',
  'shop',
  'online',
  'inv',
  'invoice',
]);

export function normalizeDescription(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/\b\d{2,}\b/g, ' ') // drop invoice numbers / store IDs
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeDescription(text: string): string[] {
  const normalized = normalizeDescription(text);
  if (!normalized) return [];
  const rawTokens = normalized.split(' ').filter((tok) => tok.length >= 2);
  const meaningful = rawTokens.filter((tok) => !STOP_WORDS.has(tok));
  const finalTokens = meaningful.length > 0 ? meaningful : rawTokens;
  return [...new Set(finalTokens)].slice(0, 10);
}

export function extractCanonicalPattern(text: string): string {
  const tokens = tokenizeDescription(text);
  if (tokens.length > 0) {
    return tokens.slice(0, 4).join(' ');
  }
  return normalizeDescription(text).slice(0, 48);
}

export function buildCombinedVendorSearchText(vendor?: string, description?: string): string {
  return [vendor?.trim() ?? '', description?.trim() ?? ''].filter(Boolean).join(' ').trim();
}

export interface RecordManualLearningInput {
  description: string;
  vendor?: string;
  categoryId: string;
  type: TransactionType;
  previousCategoryId?: string;
  timestamp?: string;
  idFactory?: (prefix: string) => string;
}

/**
 * Learns a vendor/description-to-category association from the user's manual transaction entry or edit.
 * If the user corrected a previously assigned category for the same pattern, the new rule gets
 * stronger weight (`source: 'correction'`) while conflicting rules for that exact pattern decay.
 */
export function recordManualCategorization(
  existingRules: CategoryLearningEntry[],
  input: RecordManualLearningInput
): CategoryLearningEntry[] {
  const trimmedVendor = input.vendor?.trim() ?? '';
  const trimmedDesc = input.description.trim();
  const primaryText = trimmedVendor || trimmedDesc;
  const combinedText = buildCombinedVendorSearchText(trimmedVendor, trimmedDesc);
  const normalizedPattern = extractCanonicalPattern(primaryText);
  const tokens = tokenizeDescription(combinedText);
  if (!normalizedPattern || tokens.length === 0 || !input.categoryId) {
    return existingRules;
  }

  const nowIso = input.timestamp ?? new Date().toISOString();
  const isCorrection =
    Boolean(input.previousCategoryId) && input.previousCategoryId !== input.categoryId;

  const makeId =
    input.idFactory ??
    ((prefix: string) =>
      `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);

  let matchedExisting = false;
  const updated = existingRules
    .map((rule) => {
      if (
        rule.type === input.type &&
        rule.normalizedPattern === normalizedPattern &&
        rule.categoryId === input.categoryId
      ) {
        matchedExisting = true;
        return {
          ...rule,
          pattern: trimmedDesc || trimmedVendor,
          vendor: trimmedVendor || rule.vendor,
          tokens: [...new Set([...rule.tokens, ...tokens])].slice(0, 12),
          hitCount: rule.hitCount + 1,
          weight: Math.min(10, Math.round((rule.weight + (isCorrection ? 2.0 : 1.0)) * 10) / 10),
          lastUsedAt: nowIso,
          source: isCorrection ? ('correction' as const) : rule.source,
        };
      }

      // Decay conflicting rule for the exact same normalized pattern when user re-categorizes it
      if (
        rule.type === input.type &&
        rule.normalizedPattern === normalizedPattern &&
        rule.categoryId !== input.categoryId
      ) {
        return {
          ...rule,
          weight: Math.max(0.2, Math.round((rule.weight - 1.5) * 10) / 10),
        };
      }

      return rule;
    })
    .filter((rule) => rule.weight > 0.25);

  if (!matchedExisting) {
    updated.unshift({
      id: makeId('clr'),
      pattern: trimmedDesc || trimmedVendor,
      vendor: trimmedVendor || undefined,
      normalizedPattern,
      tokens,
      categoryId: input.categoryId,
      type: input.type,
      weight: isCorrection ? 3.0 : 1.8,
      hitCount: 1,
      lastUsedAt: nowIso,
      source: isCorrection ? 'correction' : 'manual',
    });
  }

  return updated.slice(0, 120);
}

export interface CategoryAlternative {
  categoryId: string;
  categoryName: string;
  confidence: number;
}

export interface VendorHistoryStats {
  matchCount: number;
  averageAmount: number;
  lastDate: string;
  matchedVendorLabel: string;
}

export interface LocalCategorySuggestion {
  categoryId: string;
  categoryName: string;
  confidence: number; // 0..100
  reason: string;
  matchedExamples: string[];
  source: 'vendor_history' | 'learned_rule' | 'past_transactions';
  vendorStats?: VendorHistoryStats;
  alternatives: CategoryAlternative[];
}

function tokenOverlapScore(inputTokens: string[], candidateTokens: string[]): number {
  if (inputTokens.length === 0 || candidateTokens.length === 0) return 0;
  let matches = 0;
  for (const tok of inputTokens) {
    if (
      candidateTokens.some(
        (cand) =>
          cand === tok ||
          (tok.length >= 4 && cand.startsWith(tok)) ||
          (cand.length >= 4 && tok.startsWith(cand))
      )
    ) {
      matches++;
    }
  }
  if (matches === 0) return 0;
  const recallInput = matches / inputTokens.length;
  const recallCand = matches / candidateTokens.length;
  return recallInput * 0.65 + recallCand * 0.35;
}

/**
 * Suggests a category strictly from vendor identity, learned categorization rules, and historical
 * ledger transactions -- with vendor frequency and average spend analytics.
 */
export function suggestCategoryFromHistory(params: {
  vendor?: string;
  description: string;
  amount?: number | null;
  type: TransactionType;
  categories: Category[];
  transactions: Transaction[];
  learningRules: CategoryLearningEntry[];
}): LocalCategorySuggestion | null {
  const { vendor, description, amount, type, categories, transactions, learningRules } = params;
  const trimmedVendor = (vendor ?? '').trim();
  const trimmedDesc = (description ?? '').trim();
  const combinedText = buildCombinedVendorSearchText(trimmedVendor, trimmedDesc);
  if (combinedText.length < 2) return null;

  const vendorPattern = trimmedVendor ? extractCanonicalPattern(trimmedVendor) : '';
  const vendorTokens = trimmedVendor ? tokenizeDescription(trimmedVendor) : [];
  const inputPattern = extractCanonicalPattern(trimmedDesc || trimmedVendor);
  const inputTokens = tokenizeDescription(combinedText);
  if (inputTokens.length === 0) return null;

  const validCats = categories.filter((c) => c.type === type);
  const catNameMap = new Map(validCats.map((c) => [c.id, c.name]));
  if (validCats.length === 0) return null;

  interface BucketScore {
    categoryId: string;
    score: number;
    fromRule: boolean;
    fromVendor: boolean;
    examples: Set<string>;
    exactHit: boolean;
    matchedAmounts: number[];
    vendorMatchedAmounts: number[];
    latestDate: string;
    vendorLabel: string;
  }

  const buckets = new Map<string, BucketScore>();

  const addScore = (
    categoryId: string,
    delta: number,
    example: string,
    opts: {
      fromRule?: boolean;
      fromVendor?: boolean;
      strictVendorMatch?: boolean;
      exactHit?: boolean;
      amount?: number;
      date?: string;
      vendorLabel?: string;
    }
  ) => {
    if (!catNameMap.has(categoryId) || delta <= 0) return;
    const prev = buckets.get(categoryId) ?? {
      categoryId,
      score: 0,
      fromRule: false,
      fromVendor: false,
      examples: new Set<string>(),
      exactHit: false,
      matchedAmounts: [],
      vendorMatchedAmounts: [],
      latestDate: '',
      vendorLabel: '',
    };
    prev.score += delta;
    prev.fromRule = prev.fromRule || Boolean(opts.fromRule);
    prev.fromVendor = prev.fromVendor || Boolean(opts.fromVendor);
    prev.exactHit = prev.exactHit || Boolean(opts.exactHit);
    if (example && prev.examples.size < 3) {
      prev.examples.add(example);
    }
    if (typeof opts.amount === 'number' && Number.isFinite(opts.amount) && opts.amount > 0) {
      prev.matchedAmounts.push(opts.amount);
      if (opts.strictVendorMatch) {
        prev.vendorMatchedAmounts.push(opts.amount);
      }
    }
    if (opts.date && opts.date > prev.latestDate) {
      prev.latestDate = opts.date;
    }
    if (opts.vendorLabel && (!prev.vendorLabel || opts.strictVendorMatch)) {
      prev.vendorLabel = opts.vendorLabel;
    }
    buckets.set(categoryId, prev);
  };

  // 1. Score explicit learned manual & vendor rules (highest priority)
  for (const rule of learningRules) {
    if (rule.type !== type || !catNameMap.has(rule.categoryId)) continue;
    const ruleVendorPattern = rule.vendor ? extractCanonicalPattern(rule.vendor) : '';
    const ruleVendorTokens = rule.vendor ? tokenizeDescription(rule.vendor) : [];

    const exactVendor =
      Boolean(vendorPattern) &&
      (ruleVendorPattern === vendorPattern || rule.normalizedPattern === vendorPattern);
    const exactDesc = rule.normalizedPattern === inputPattern;
    const exact = exactVendor || exactDesc;

    const vendorOverlap =
      vendorTokens.length > 0
        ? Math.max(
            tokenOverlapScore(vendorTokens, ruleVendorTokens),
            tokenOverlapScore(vendorTokens, rule.tokens)
          )
        : 0;
    const descOverlap = tokenOverlapScore(inputTokens, rule.tokens);
    const bestOverlap = exact ? 1 : Math.max(vendorOverlap * 1.15, descOverlap);

    if (bestOverlap >= 0.34) {
      const ruleBoost = 1 + Math.min(2.5, rule.weight * 0.4 + Math.log2(rule.hitCount + 1) * 0.45);
      const exactBonus = exactVendor ? 6.0 : exactDesc ? 4.5 : 0;
      const correctionBonus = rule.source === 'correction' ? 1.4 : 1.0;
      const vendorMultiplier = vendorOverlap >= 0.5 ? 1.35 : 1.0;
      addScore(
        rule.categoryId,
        (bestOverlap * 3.2 * ruleBoost * vendorMultiplier + exactBonus) * correctionBonus,
        rule.vendor ? `${rule.vendor} -- ${rule.pattern}` : rule.pattern,
        {
          fromRule: true,
          fromVendor: exactVendor || vendorOverlap >= 0.5,
          strictVendorMatch: exactVendor || vendorOverlap >= 0.75,
          exactHit: exact,
          vendorLabel: rule.vendor || rule.pattern,
        }
      );
    }
  }

  // 2. Score historical transactions in the ledger (vendor-weighted + amount proximity boost)
  for (const tx of transactions) {
    if (tx.type !== type || !catNameMap.has(tx.categoryId)) continue;
    const txVendorText = tx.vendor?.trim() ?? '';
    const txVendorPattern = txVendorText ? extractCanonicalPattern(txVendorText) : '';
    const txVendorTokens = txVendorText ? tokenizeDescription(txVendorText) : [];
    const txDescPattern = extractCanonicalPattern(tx.description);
    const txCombinedTokens = tokenizeDescription(
      buildCombinedVendorSearchText(txVendorText, tx.description)
    );
    if (txCombinedTokens.length === 0) continue;

    const exactVendor =
      Boolean(vendorPattern) &&
      (txVendorPattern === vendorPattern ||
        txDescPattern === vendorPattern ||
        normalizeDescription(tx.description).includes(vendorPattern));
    const exactDesc = Boolean(trimmedDesc) && txDescPattern === inputPattern;
    const exact = exactVendor || exactDesc;

    const vendorOverlap =
      vendorTokens.length > 0
        ? Math.max(
            tokenOverlapScore(vendorTokens, txVendorTokens),
            tokenOverlapScore(vendorTokens, txCombinedTokens)
          )
        : 0;
    const combinedOverlap = tokenOverlapScore(inputTokens, txCombinedTokens);
    const bestOverlap = exact ? 1 : Math.max(vendorOverlap * 1.2, combinedOverlap);

    if (bestOverlap >= 0.36) {
      // Gentle bonus when the new amount is in a similar band (within 35%) of historical spend
      let amountProximityBoost = 1.0;
      if (
        typeof amount === 'number' &&
        Number.isFinite(amount) &&
        amount > 0 &&
        tx.amount > 0
      ) {
        const ratio = Math.abs(amount - tx.amount) / Math.max(amount, tx.amount);
        if (ratio <= 0.35) {
          amountProximityBoost = 1.18;
        }
      }

      const vendorBonus = exactVendor ? 4.2 : vendorOverlap >= 0.5 ? 1.8 : 0;
      const baseDelta = (bestOverlap * 2.2 + (exactDesc ? 2.4 : 0) + vendorBonus) * amountProximityBoost;
      addScore(
        tx.categoryId,
        baseDelta,
        txVendorText ? `${txVendorText} (${tx.description})` : tx.description,
        {
          fromRule: false,
          fromVendor: exactVendor || vendorOverlap >= 0.5,
          strictVendorMatch: exactVendor || (vendorTokens.length > 0 && vendorOverlap >= 0.75),
          exactHit: exact,
          amount: tx.amount,
          date: tx.date,
          vendorLabel: txVendorText || tx.description,
        }
      );
    }
  }

  const ranked = [...buckets.values()].sort((a, b) => b.score - a.score);
  if (ranked.length === 0 || ranked[0].score < 0.75) {
    return null;
  }

  const top = ranked[0];
  const totalScore = ranked.reduce((s, r) => s + r.score, 0) || 1;
  const dominance = top.score / totalScore;

  // Map score + dominance to realistic 54%..98% confidence
  const rawConf = top.exactHit
    ? Math.min(98, Math.round(86 + dominance * 12))
    : Math.min(95, Math.round(52 + Math.min(1, top.score / 5) * 28 + dominance * 15));

  const matchedExamples = [...top.examples];
  const statAmounts =
    top.vendorMatchedAmounts.length > 0 ? top.vendorMatchedAmounts : top.matchedAmounts;
  const vendorStats: VendorHistoryStats | undefined =
    statAmounts.length > 0
      ? {
          matchCount: statAmounts.length,
          averageAmount:
            Math.round((statAmounts.reduce((s, n) => s + n, 0) / statAmounts.length) * 100) / 100,
          lastDate: top.latestDate,
          matchedVendorLabel: top.vendorLabel || matchedExamples[0] || trimmedVendor,
        }
      : undefined;

  const reason =
    top.fromVendor && vendorStats
      ? `Vendor pattern matched ${vendorStats.matchCount} prior ${
          vendorStats.matchCount === 1 ? 'entry' : 'entries'
        } (${matchedExamples[0]})`
      : top.exactHit
      ? `Exact match with past manual entry "${matchedExamples[0]}"`
      : top.fromRule
      ? `Learned from your manual pattern "${matchedExamples[0]}"`
      : `Matches past ledger entry "${matchedExamples[0]}"`;

  const alternatives: CategoryAlternative[] = ranked.slice(1, 3).map((alt) => ({
    categoryId: alt.categoryId,
    categoryName: catNameMap.get(alt.categoryId) ?? alt.categoryId,
    confidence: Math.max(15, Math.min(rawConf - 5, Math.round((alt.score / totalScore) * 100))),
  }));

  const source: LocalCategorySuggestion['source'] = top.fromVendor
    ? 'vendor_history'
    : top.fromRule
    ? 'learned_rule'
    : 'past_transactions';

  return {
    categoryId: top.categoryId,
    categoryName: catNameMap.get(top.categoryId) ?? top.categoryId,
    confidence: rawConf,
    reason,
    matchedExamples,
    source,
    vendorStats,
    alternatives,
  };
}

export interface FewShotCategoryExample {
  vendor?: string;
  description: string;
  amount?: number;
  categoryId: string;
  categoryName: string;
  source: 'correction' | 'manual' | 'history';
}

/**
 * Selects the most relevant and recent vendor & manual user categorizations to send as few-shot
 * learning context to the server-side Gemini AI categorization endpoint.
 */
export function buildFewShotExamplesForAi(params: {
  vendor?: string;
  description: string;
  type: TransactionType;
  categories: Category[];
  transactions: Transaction[];
  learningRules: CategoryLearningEntry[];
  limit?: number;
}): FewShotCategoryExample[] {
  const { vendor, description, type, categories, transactions, learningRules, limit = 25 } = params;
  const catMap = new Map(categories.filter((c) => c.type === type).map((c) => [c.id, c.name]));
  const inputTokens = tokenizeDescription(buildCombinedVendorSearchText(vendor, description));
  const seen = new Set<string>();
  const collected: { example: FewShotCategoryExample; priority: number }[] = [];

  for (const rule of learningRules) {
    if (rule.type !== type || !catMap.has(rule.categoryId)) continue;
    const key = `${rule.normalizedPattern}|${rule.categoryId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const relevance = tokenOverlapScore(inputTokens, rule.tokens);
    collected.push({
      example: {
        vendor: rule.vendor,
        description: rule.pattern,
        categoryId: rule.categoryId,
        categoryName: catMap.get(rule.categoryId)!,
        source: rule.source,
      },
      priority: 10 + relevance * 22 + rule.weight + (rule.source === 'correction' ? 5 : 0),
    });
  }

  for (const tx of transactions) {
    if (tx.type !== type || !catMap.has(tx.categoryId)) continue;
    const combined = buildCombinedVendorSearchText(tx.vendor, tx.description);
    const pat = extractCanonicalPattern(combined);
    const key = `${pat}|${tx.categoryId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const relevance = tokenOverlapScore(inputTokens, tokenizeDescription(combined));
    collected.push({
      example: {
        vendor: tx.vendor,
        description: tx.description,
        amount: tx.amount,
        categoryId: tx.categoryId,
        categoryName: catMap.get(tx.categoryId)!,
        source: 'history',
      },
      priority: 3 + relevance * 18 + (tx.vendor ? 2 : 0),
    });
  }

  return collected
    .sort((a, b) => b.priority - a.priority)
    .slice(0, limit)
    .map((item) => item.example);
}

/**
 * Seeds initial learned patterns from existing transactions so the learning engine has
 * baseline entries visible in the Pattern Manager immediately on first load.
 */
export function createSeedCategoryLearningRules(): CategoryLearningEntry[] {
  return [
    {
      id: 'clr_seed_1',
      vendor: 'Harborview Properties',
      pattern: 'Apartment Lease',
      normalizedPattern: 'apartment lease',
      tokens: ['harborview', 'properties', 'apartment', 'lease', 'rent'],
      categoryId: 'cat_housing',
      type: 'expense',
      weight: 3.0,
      hitCount: 3,
      lastUsedAt: '2026-11-02T09:00:00Z',
      source: 'manual',
    },
    {
      id: 'clr_seed_2',
      vendor: 'Whole Foods Market',
      pattern: 'Monthly Groceries & Markets',
      normalizedPattern: 'groceries markets',
      tokens: ['whole', 'foods', 'market', 'groceries', 'markets', 'provisions', 'supermarket'],
      categoryId: 'cat_groceries',
      type: 'expense',
      weight: 2.8,
      hitCount: 3,
      lastUsedAt: '2026-11-18T14:20:00Z',
      source: 'manual',
    },
    {
      id: 'clr_seed_3',
      vendor: 'Figma & AWS Cloud',
      pattern: 'Cloud Hosting & Design Tools',
      normalizedPattern: 'cloud hosting design tools',
      tokens: ['cloud', 'hosting', 'design', 'tools', 'aws', 'saas', 'figma', 'github', 'vercel'],
      categoryId: 'cat_software',
      type: 'expense',
      weight: 2.6,
      hitCount: 2,
      lastUsedAt: '2026-11-15T11:10:00Z',
      source: 'manual',
    },
    {
      id: 'clr_seed_4',
      vendor: 'Uplift Desk Co',
      pattern: 'Ergonomic Desk Accessories',
      normalizedPattern: 'ergonomic desk accessories',
      tokens: ['uplift', 'ergonomic', 'desk', 'accessories', 'supplies', 'monitor'],
      categoryId: 'cat_office',
      type: 'expense',
      weight: 2.2,
      hitCount: 2,
      lastUsedAt: '2026-10-22T16:00:00Z',
      source: 'manual',
    },
    {
      id: 'clr_seed_5',
      vendor: 'Northstar Advisory',
      pattern: 'Northstar Advisory Retainer',
      normalizedPattern: 'northstar advisory retainer',
      tokens: ['northstar', 'advisory', 'retainer', 'kestrel', 'audit'],
      categoryId: 'cat_retainer',
      type: 'income',
      weight: 3.0,
      hitCount: 3,
      lastUsedAt: '2026-11-06T10:00:00Z',
      source: 'manual',
    },
  ];
}
