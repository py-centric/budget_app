// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {absCents} from './money.ts';
import type {MerchantCategory, Transaction} from './types.ts';

export interface MlCategoryAlternative {
  category: MerchantCategory;
  probability: number; // 0..1
}

export interface MlCategoryPrediction {
  suggestedCategory: MerchantCategory;
  confidence: number; // 0..1
  topAlternatives: MlCategoryAlternative[];
  matchedHistoricalMerchant: string | null;
  matchedHistoricalCategory: MerchantCategory | null;
  historicalSupportCount: number;
  matchedFeatures: string[];
  modelDriven: boolean; // True when historical ML evidence exceeded prior baseline
  differsFromRuleCategory: boolean;
}

interface ExemplarCentroid {
  merchantLabel: string;
  category: MerchantCategory;
  supportCount: number;
  tfidfWeights: Map<string, number>;
  norm: number;
  polaritySign: 'debit' | 'credit';
}

export interface TrainedMerchantCategoryModel {
  trainedSampleCount: number;
  uniqueMerchantPatternsCount: number;
  categories: MerchantCategory[];
  classPriorsLog: Map<MerchantCategory, number>;
  featureLogLikelihoods: Map<MerchantCategory, Map<string, number>>;
  defaultUnseenLogLikelihood: Map<MerchantCategory, number>;
  idfMap: Map<string, number>;
  centroids: ExemplarCentroid[];
}

const STOP_TOKENS = new Set([
  'pos',
  'purchase',
  'card',
  'vc',
  'biz',
  'debit',
  'order',
  'payment',
  'za',
  'sa',
  'cpt',
  'jnb',
  'pty',
  'ltd',
  'the',
  'and',
  'for',
  'ref',
  'txn',
]);

// Common South African statement abbreviations mapped into canonical token aliases
// so character n-grams + domain morphology generalize across truncated bank narrations
const MORPHOLOGY_ALIASES: [RegExp, string][] = [
  [/\bww\b|\bwoolwr?ths?\b/g, 'woolworths'],
  [/\bchkrs?\b|\bsixty\s*60\b|\b60\/60\b/g, 'checkers sixty60'],
  [/\bpnp\b/g, 'pick pay'],
  [/\bvoda\b/g, 'vodacom'],
  [/\bdstv\b|\bmchoice\b/g, 'multichoice dstv'],
  [/\bdisc\b/g, 'discovery'],
  [/\bm365\b|\bmsft\b/g, 'microsoft 365'],
  [/\bsbsa\b|\bstd\s*bnk\b/g, 'standard bank'],
  [/\bmgmt\b|\bmngmt\b/g, 'management'],
  [/\bchg\b|\bchrgs?\b/g, 'fee'],
  [/\bint\s*pos\b|\bfx\b/g, 'currency conversion'],
];

/**
 * Extracts weighted lexical + subword character n-gram + polarity/magnitude features
 * from a bank statement narration and amount.
 */
export function extractTransactionMlFeatures(
  description: string,
  amountCents: bigint,
  normalizedMerchantHint?: string,
): Map<string, number> {
  const features = new Map<string, number>();
  const addFeat = (key: string, weight: number) => {
    features.set(key, (features.get(key) ?? 0) + weight);
  };

  let normalizedText = `${description} ${normalizedMerchantHint && normalizedMerchantHint !== 'Other' ? normalizedMerchantHint : ''}`
    .toLowerCase()
    // Strip masked card/account tails like CARD*4829, VC*8841, ****7712
    .replace(/(?:card|vc|biz|\*+|•+)\s*\*?\s*\d{3,6}\b/g, ' ')
    .replace(/\b\d{4}[-/]\d{2}[-/]\d{2}\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, expansion] of MORPHOLOGY_ALIASES) {
    if (pattern.test(normalizedText)) {
      normalizedText = `${normalizedText} ${expansion}`;
    }
  }

  const rawTokens = normalizedText
    .split(' ')
    .filter((t) => t.length >= 2 && !STOP_TOKENS.has(t) && !/^\d+$/.test(t));

  // 1. Word unigrams (high weight)
  for (const tok of rawTokens) {
    addFeat(`w:${tok}`, 2.4);
  }

  // 2. Word bigrams (captures multi-word merchant phrases e.g. "woolworths_food", "monthly_fee", "sars_efiling")
  for (let i = 0; i < rawTokens.length - 1; i++) {
    addFeat(`bg:${rawTokens[i]}_${rawTokens[i + 1]}`, 2.8);
  }

  // 3. Subword character 3-grams and 4-grams on distinctive tokens (resilient to OCR typos & bank truncation)
  const uniqueTokens = Array.from(new Set(rawTokens)).slice(0, 8);
  for (const tok of uniqueTokens) {
    if (tok.length >= 4) {
      const padded = `^${tok}$`;
      for (let i = 0; i <= padded.length - 4; i++) {
        addFeat(`c4:${padded.slice(i, i + 4)}`, 0.55);
      }
      for (let i = 0; i <= tok.length - 3; i++) {
        addFeat(`c3:${tok.slice(i, i + 3)}`, 0.35);
      }
    }
  }

  // 4. Cashflow direction & ZAR magnitude bucket features
  const isCredit = amountCents > 0n;
  addFeat(isCredit ? 'meta:sign_credit' : 'meta:sign_debit', 1.8);

  const abs = absCents(amountCents);
  if (abs < 8_000n) addFeat('meta:mag_micro', 0.6);
  else if (abs < 50_000n) addFeat('meta:mag_small', 0.6);
  else if (abs < 350_000n) addFeat('meta:mag_medium', 0.6);
  else addFeat('meta:mag_large', 0.6);

  return features;
}

/**
 * Trains an in-browser hybrid Machine Learning classifier (Laplace-smoothed Multinomial
 * Naive Bayes + TF-IDF Merchant Centroid Cosine Similarity) directly from the user's
 * historical transaction ledger.
 */
export function trainMerchantCategoryModel(
  historicalTransactions: Transaction[],
): TrainedMerchantCategoryModel {
  const validHistory = historicalTransactions.filter(
    (tx) => Boolean(tx.description?.trim()) && Boolean(tx.category),
  );

  const classCounts = new Map<MerchantCategory, number>();
  const classFeatureWeights = new Map<MerchantCategory, Map<string, number>>();
  const classTotalWeight = new Map<MerchantCategory, number>();
  const docFreq = new Map<string, number>();
  const vocabulary = new Set<string>();

  // Group by (normalizedMerchant, category, polarity) to form historical merchant centroids
  const centroidAccum = new Map<
    string,
    {
      merchantLabel: string;
      category: MerchantCategory;
      polaritySign: 'debit' | 'credit';
      supportCount: number;
      rawFeatureSums: Map<string, number>;
    }
  >();

  for (const tx of validHistory) {
    const cat = tx.category;
    classCounts.set(cat, (classCounts.get(cat) ?? 0) + 1);

    const feats = extractTransactionMlFeatures(
      tx.description,
      tx.amountCents,
      tx.normalizedMerchant,
    );

    let catMap = classFeatureWeights.get(cat);
    if (!catMap) {
      catMap = new Map<string, number>();
      classFeatureWeights.set(cat, catMap);
    }

    let weightAdded = 0;
    for (const [feat, w] of feats.entries()) {
      vocabulary.add(feat);
      docFreq.set(feat, (docFreq.get(feat) ?? 0) + 1);
      catMap.set(feat, (catMap.get(feat) ?? 0) + w);
      weightAdded += w;
    }
    classTotalWeight.set(cat, (classTotalWeight.get(cat) ?? 0) + weightAdded);

    const polaritySign: 'debit' | 'credit' = tx.amountCents >= 0n ? 'credit' : 'debit';
    const merchantLabel = tx.normalizedMerchant || tx.description.slice(0, 32);
    const cKey = `${merchantLabel}::${cat}::${polaritySign}`;
    const existingCentroid = centroidAccum.get(cKey) ?? {
      merchantLabel,
      category: cat,
      polaritySign,
      supportCount: 0,
      rawFeatureSums: new Map<string, number>(),
    };
    existingCentroid.supportCount += 1;
    for (const [feat, w] of feats.entries()) {
      if (feat.startsWith('meta:')) continue; // Keep centroids purely lexical/morphological
      existingCentroid.rawFeatureSums.set(
        feat,
        (existingCentroid.rawFeatureSums.get(feat) ?? 0) + w,
      );
    }
    centroidAccum.set(cKey, existingCentroid);
  }

  const categories = Array.from(classCounts.keys());
  const totalDocs = Math.max(1, validHistory.length);
  const vocabSize = Math.max(1, vocabulary.size);
  const alpha = 0.35; // Additive Laplace/Lidstone smoothing hyperparameter

  const classPriorsLog = new Map<MerchantCategory, number>();
  const featureLogLikelihoods = new Map<
    MerchantCategory,
    Map<string, number>
  >();
  const defaultUnseenLogLikelihood = new Map<MerchantCategory, number>();

  for (const cat of categories) {
    const cCount = classCounts.get(cat) ?? 1;
    classPriorsLog.set(
      cat,
      Math.log((cCount + 0.5) / (totalDocs + categories.length * 0.5)),
    );

    const catMap = classFeatureWeights.get(cat) ?? new Map<string, number>();
    const denom = (classTotalWeight.get(cat) ?? 0) + alpha * vocabSize;
    defaultUnseenLogLikelihood.set(cat, Math.log(alpha / denom));

    const logMap = new Map<string, number>();
    for (const [feat, wSum] of catMap.entries()) {
      logMap.set(feat, Math.log((wSum + alpha) / denom));
    }
    featureLogLikelihoods.set(cat, logMap);
  }

  // Compute smoothed IDF weights for TF-IDF centroid similarity
  const idfMap = new Map<string, number>();
  for (const [feat, df] of docFreq.entries()) {
    idfMap.set(feat, Math.log(1 + (totalDocs + 1) / (df + 1)));
  }

  const centroids: ExemplarCentroid[] = [];
  for (const item of centroidAccum.values()) {
    const tfidfWeights = new Map<string, number>();
    let sqSum = 0;
    for (const [feat, rawSum] of item.rawFeatureSums.entries()) {
      const tf = 1 + Math.log(1 + rawSum / item.supportCount);
      const idf = idfMap.get(feat) ?? 1.0;
      const val = tf * idf;
      tfidfWeights.set(feat, val);
      sqSum += val * val;
    }
    const norm = Math.sqrt(sqSum) || 1;
    centroids.push({
      merchantLabel: item.merchantLabel,
      category: item.category,
      supportCount: item.supportCount,
      tfidfWeights,
      norm,
      polaritySign: item.polaritySign,
    });
  }

  return {
    trainedSampleCount: validHistory.length,
    uniqueMerchantPatternsCount: centroids.length,
    categories,
    classPriorsLog,
    featureLogLikelihoods,
    defaultUnseenLogLikelihood,
    idfMap,
    centroids,
  };
}

/**
 * Predicts the best MerchantCategory for an imported transaction using the trained
 * Multinomial Naive Bayes + TF-IDF Nearest-Merchant-Centroid ensemble.
 */
export function predictTransactionCategory(
  model: TrainedMerchantCategoryModel,
  tx: {
    description: string;
    amountCents: bigint;
    category?: MerchantCategory;
  },
): MlCategoryPrediction {
  const fallbackCategory: MerchantCategory = tx.category ?? 'Other';

  if (model.trainedSampleCount === 0 || model.categories.length === 0) {
    return {
      suggestedCategory: fallbackCategory,
      confidence: 0.5,
      topAlternatives: [{category: fallbackCategory, probability: 1}],
      matchedHistoricalMerchant: null,
      matchedHistoricalCategory: null,
      historicalSupportCount: 0,
      matchedFeatures: [],
      modelDriven: false,
      differsFromRuleCategory: false,
    };
  }

  // Extract features purely from raw description + amountCents (without leaking rule-based normalizedMerchant)
  // so historical user recategorizations and learned patterns genuinely drive inference!
  const queryFeatures = extractTransactionMlFeatures(tx.description, tx.amountCents);
  const polaritySign: 'debit' | 'credit' = tx.amountCents >= 0n ? 'credit' : 'debit';

  // 1. Multinomial Naive Bayes log-posterior scoring
  const logScores = new Map<MerchantCategory, number>();
  let maxLog = -Infinity;

  for (const cat of model.categories) {
    let score = model.classPriorsLog.get(cat) ?? -3;
    const catLikes = model.featureLogLikelihoods.get(cat)!;
    const unseenLog = model.defaultUnseenLogLikelihood.get(cat) ?? -10;

    for (const [feat, qWeight] of queryFeatures.entries()) {
      const featLog = catLikes.get(feat) ?? unseenLog;
      score += qWeight * featLog;
    }
    // Temperature scaling so character n-gram correlations produce well-calibrated probabilities
    const scaled = score * 0.22;
    logScores.set(cat, scaled);
    if (scaled > maxLog) maxLog = scaled;
  }

  let expSum = 0;
  const nbProbs = new Map<MerchantCategory, number>();
  for (const [cat, sc] of logScores.entries()) {
    const e = Math.exp(sc - maxLog);
    nbProbs.set(cat, e);
    expSum += e;
  }
  for (const [cat, e] of nbProbs.entries()) {
    nbProbs.set(cat, e / (expSum || 1));
  }

  // 2. TF-IDF Cosine Similarity against historical merchant centroids
  const queryTfidf = new Map<string, number>();
  let qSq = 0;
  for (const [feat, w] of queryFeatures.entries()) {
    if (feat.startsWith('meta:')) continue;
    const idf = model.idfMap.get(feat) ?? 0;
    if (idf <= 0) continue; // Unseen lexical token
    const val = (1 + Math.log(1 + w)) * idf;
    queryTfidf.set(feat, val);
    qSq += val * val;
  }
  const qNorm = Math.sqrt(qSq);

  let bestCentroid: ExemplarCentroid | null = null;
  let bestSimilarity = 0;
  const maxSimByCategory = new Map<MerchantCategory, number>();

  if (qNorm > 0) {
    for (const centroid of model.centroids) {
      let dot = 0;
      for (const [feat, qVal] of queryTfidf.entries()) {
        const cVal = centroid.tfidfWeights.get(feat);
        if (cVal !== undefined) {
          dot += qVal * cVal;
        }
      }
      if (dot <= 0) continue;
      let sim = dot / (qNorm * centroid.norm);
      if (centroid.polaritySign !== polaritySign) {
        sim *= 0.35; // Penalize opposite cashflow polarity
      }
      if (sim > (maxSimByCategory.get(centroid.category) ?? 0)) {
        maxSimByCategory.set(centroid.category, sim);
      }
      if (sim > bestSimilarity) {
        bestSimilarity = sim;
        bestCentroid = centroid;
      }
    }
  }

  // Softmax over category similarities for smooth blending
  let simWeightSum = 0;
  const simProbs = new Map<MerchantCategory, number>();
  for (const cat of model.categories) {
    const s = maxSimByCategory.get(cat) ?? 0;
    const w = Math.exp(s * 6.5) - 0.95;
    simProbs.set(cat, Math.max(0.01, w));
    simWeightSum += Math.max(0.01, w);
  }
  for (const [cat, w] of simProbs.entries()) {
    simProbs.set(cat, w / (simWeightSum || 1));
  }

  // 3. Ensemble Blend: combine Naive Bayes posterior + Historical Merchant Centroid similarity
  // If lexical similarity to a known merchant is strong (>= 0.35), weight nearest-centroid heavily
  const simBlendAlpha = bestSimilarity >= 0.35 ? 0.58 : 0.32;
  const combined: MlCategoryAlternative[] = model.categories.map((cat) => {
    const pNb = nbProbs.get(cat) ?? 0;
    const pSim = simProbs.get(cat) ?? 0;
    return {
      category: cat,
      probability: (1 - simBlendAlpha) * pNb + simBlendAlpha * pSim,
    };
  });

  // Normalize and sort descending
  const totalProb = combined.reduce((s, c) => s + c.probability, 0) || 1;
  for (const item of combined) {
    item.probability = Number((item.probability / totalProb).toFixed(4));
  }
  combined.sort((a, b) => b.probability - a.probability);

  const top = combined[0];
  // Calibrate confidence based on both posterior concentration and lexical overlap
  const rawConfidence =
    bestSimilarity >= 0.18
      ? Math.min(0.99, top.probability * 0.72 + bestSimilarity * 0.38)
      : top.probability * 0.65;

  const modelDriven = bestSimilarity >= 0.16 || top.probability >= 0.48;
  const chosenCategory =
    modelDriven || fallbackCategory === 'Other'
      ? top.category
      : fallbackCategory;

  const confidence = Number(
    Math.max(0.25, Math.min(0.99, rawConfidence)).toFixed(2),
  );

  // Extract human-readable matched word/bigram tokens that contributed to the chosen category
  const chosenLikes = model.featureLogLikelihoods.get(chosenCategory);
  const unseenBase = model.defaultUnseenLogLikelihood.get(chosenCategory) ?? -10;
  const scoredTokens: {label: string; gain: number}[] = [];

  if (chosenLikes) {
    for (const [feat] of queryFeatures.entries()) {
      if (!feat.startsWith('w:') && !feat.startsWith('bg:')) continue;
      const ll = chosenLikes.get(feat);
      if (ll !== undefined && ll > unseenBase + 0.5) {
        const cleanLabel = feat
          .replace(/^(w:|bg:)/, '')
          .replace(/_/g, ' ');
        scoredTokens.push({
          label: cleanLabel,
          gain: ll - unseenBase,
        });
      }
    }
  }
  scoredTokens.sort((a, b) => b.gain - a.gain);
  const matchedFeatures = Array.from(
    new Set(scoredTokens.map((t) => t.label)),
  ).slice(0, 3);

  return {
    suggestedCategory: chosenCategory,
    confidence,
    topAlternatives: combined.slice(0, 3),
    matchedHistoricalMerchant:
      bestCentroid && bestSimilarity >= 0.16
        ? bestCentroid.merchantLabel
        : null,
    matchedHistoricalCategory:
      bestCentroid && bestSimilarity >= 0.16 ? bestCentroid.category : null,
    historicalSupportCount:
      bestCentroid && bestSimilarity >= 0.16 ? bestCentroid.supportCount : 0,
    matchedFeatures,
    modelDriven,
    differsFromRuleCategory:
      tx.category !== undefined && chosenCategory !== tx.category,
  };
}

export function predictBatchCategories(
  model: TrainedMerchantCategoryModel,
  importedRows: {
    description: string;
    amountCents: bigint;
    category?: MerchantCategory;
  }[],
): MlCategoryPrediction[] {
  return importedRows.map((row) => predictTransactionCategory(model, row));
}

/**
 * Generates an abbreviated / unfamiliar South African bank statement CSV sample
 * containing truncated merchant narrations (e.g. "WW FOOD SANDTON", "CHKRS 60 BRYANSTON",
 * "VODA DEBIT MANDATE", "MCHOICE STREAMING") where historical ML merchant pattern
 * recognition resolves categories that generic exact-name rules miss.
 */
export function generateMlChallengeStatementCsv(): {
  filename: string;
  content: string;
} {
  return {
    filename: 'Nedbank_Savvy_Abbreviated_Statement_Dec2026.csv',
    content: [
      'Nedbank Savvy Bundle Account ****5418',
      'Date,Description,Amount,Balance',
      '2026-12-01,SAVVY BUNDLE MONTHLY MGMT CHG,-295.00,38450.00',
      '2026-12-02,WW FOOD SANDTON CITY,-1345.80,37104.20',
      '2026-12-03,CHKRS 60 BRYANSTON,-782.40,36321.80',
      '2026-12-04,VODA CONTRACT MANDATE,-799.00,35522.80',
      '2026-12-04,XERO CLOUD INV 9921,-785.00,34737.80',
      '2026-12-05,TASHAS ROSEBANK SQUARE,-510.00,34227.80',
      '2026-12-06,MCHOICE STREAMING DEBIT,-979.00,33248.80',
    ].join('\n'),
  };
}
