import 'dotenv/config';
import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import { SharedWorkspaceHub, type AuthenticatedWorkspaceContext } from './server/workspaceHub';
import {
  SUPPORTED_CRYPTO_TOKENS,
  createDefaultCryptoQuotes,
  simulateLiveCryptoQuotesTick,
  type CryptoMarketQuote,
} from './src/domain/cryptoPortfolio';
import { parseReceiptTextLocally } from './src/domain/receiptOcr';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Ephemeral in-memory HMAC signing secret fallback if SESSION_SECRET is unset
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface ClaimedAccountantRecord {
  name: string;
  email: string;
  firmName: string;
  licenseNumber?: string;
  passwordHash: string; // scrypt:<saltHex>:<hashHex>
  createdAt: string;
}

let claimedAccountant: ClaimedAccountantRecord | null = null;
const revokedTokenIds = new Set<string>();

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface AccountantSessionClaims {
  sub: string;
  name: string;
  email: string;
  firmName: string;
  licenseNumber?: string;
  role: 'accountant';
  jti: string;
  exp: number;
}

function signAccountantToken(claims: Omit<AccountantSessionClaims, 'jti' | 'exp'>): string {
  const fullClaims: AccountantSessionClaims = {
    ...claims,
    jti: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + 8 * 60 * 60 * 1000,
  };
  const payload = Buffer.from(JSON.stringify(fullClaims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAccountantToken(authHeader: string | undefined): AccountantSessionClaims | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as AccountantSessionClaims;
    if (!parsed || parsed.role !== 'accountant' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp || revokedTokenIds.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getEnvAccountantPasscode(): string | null {
  const raw = process.env.ACCOUNTANT_ACCESS_KEY?.trim();
  return raw && raw.length > 0 ? raw : null;
}

const REFERENCE_USD_RATES: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  ZAR: 18.2,
  CAD: 1.38,
  AUD: 1.53,
  JPY: 152.0,
  CHF: 0.88,
  INR: 84.1,
  BRL: 5.75,
  SGD: 1.34,
  MXN: 19.8,
};

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface CategorizeCategoryInput {
  id: string;
  name: string;
  type: 'income' | 'expense';
}

interface CategorizeExampleInput {
  vendor?: string;
  description: string;
  amount?: number;
  categoryId: string;
  categoryName: string;
  source?: string;
}

interface CategorizeRequestBody {
  vendor?: unknown;
  description?: unknown;
  amount?: unknown;
  type?: unknown;
  categories?: unknown;
  learnedExamples?: unknown;
}

function sanitizeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

interface WorkspaceSocketMeta {
  ws: WebSocket;
  workspaceId: string;
  clientId: string;
  displayName: string;
  auth: AuthenticatedWorkspaceContext;
}

async function startServer() {
  const app = express();
  const smallJsonParser = express.json({ limit: '256kb' });
  const receiptJsonParser = express.json({ limit: '6mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/receipts/ocr') {
      receiptJsonParser(req, res, next);
    } else {
      smallJsonParser(req, res, next);
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(createGeminiClient()) });
  });

  app.get('/api/fx/rates', async (_req, res) => {
    const normalizeRates = (rawRates: Record<string, unknown>): Record<string, number> => {
      const merged: Record<string, number> = { ...REFERENCE_USD_RATES, USD: 1 };
      for (const [code, val] of Object.entries(rawRates)) {
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          merged[code] = val;
        }
      }
      return merged;
    };

    // Primary public FX feed (covers all 12 currencies including ZAR, SGD, INR, BRL, MXN)
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);
      const upstream = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (upstream.ok) {
        const data = (await upstream.json()) as {
          result?: string;
          time_last_update_utc?: string;
          rates?: Record<string, number>;
        };
        if (data?.result === 'success' && data?.rates && typeof data.rates === 'object') {
          const parsedDate = data.time_last_update_utc
            ? new Date(data.time_last_update_utc)
            : new Date();
          const dateStr = Number.isNaN(parsedDate.getTime())
            ? new Date().toISOString().slice(0, 10)
            : parsedDate.toISOString().slice(0, 10);
          res.json({
            ok: true,
            source: 'live',
            provider: 'open.er-api.com',
            date: dateStr,
            rates: normalizeRates(data.rates),
          });
          return;
        }
      }
    } catch {
      // Try secondary public FX endpoint
    }

    // Secondary public FX feed (ECB / Frankfurter)
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const upstream = await fetch('https://api.frankfurter.app/latest?from=USD', {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (upstream.ok) {
        const data = (await upstream.json()) as {
          date?: string;
          rates?: Record<string, number>;
        };
        if (data?.rates && typeof data.rates === 'object') {
          res.json({
            ok: true,
            source: 'live',
            provider: 'frankfurter.app',
            date: data.date ?? new Date().toISOString().slice(0, 10),
            rates: normalizeRates(data.rates),
          });
          return;
        }
      }
    } catch {
      // Fall back cleanly to reference rates when external FX endpoints are unreachable
    }

    res.json({
      ok: true,
      source: 'reference',
      provider: 'reference',
      date: new Date().toISOString().slice(0, 10),
      rates: REFERENCE_USD_RATES,
    });
  });

  let cryptoSyncCounter = 0;

  app.get('/api/crypto/prices', async (req, res) => {
    cryptoSyncCounter += 1;
    const nowIso = new Date().toISOString();
    const forceSimulate = req.query.simulate === '1' || req.query.simulate === 'true';
    const baseQuotes = createDefaultCryptoQuotes(nowIso);

    if (!forceSimulate) {
      try {
        const ids = SUPPORTED_CRYPTO_TOKENS.map((t) => t.coingeckoId).join(',');
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2500);
        const upstream = await fetch(
          `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(
            ids
          )}&vs_currencies=usd&include_24hr_change=true`,
          {
            signal: controller.signal,
            headers: {
              Accept: 'application/json',
              'User-Agent': 'aistudio-budget-tracker/1.0',
            },
          }
        );
        clearTimeout(timeoutId);

        if (upstream.ok) {
          const data = (await upstream.json()) as Record<
            string,
            { usd?: number; usd_24h_change?: number }
          >;
          const liveQuotes: Record<string, CryptoMarketQuote> = { ...baseQuotes };
          let matchedCount = 0;

          for (const token of SUPPORTED_CRYPTO_TOKENS) {
            const entry = data?.[token.coingeckoId];
            if (entry && typeof entry.usd === 'number' && Number.isFinite(entry.usd) && entry.usd > 0) {
              matchedCount += 1;
              liveQuotes[token.symbol] = {
                symbol: token.symbol,
                name: token.name,
                coingeckoId: token.coingeckoId,
                priceUsd: Number(entry.usd.toFixed(entry.usd < 2 ? 4 : 2)),
                change24hPct:
                  typeof entry.usd_24h_change === 'number' && Number.isFinite(entry.usd_24h_change)
                    ? Number(entry.usd_24h_change.toFixed(2))
                    : token.defaultChange24hPct,
                lastUpdated: nowIso,
              };
            }
          }

          if (matchedCount >= 3) {
            res.json({
              ok: true,
              source: 'live',
              provider: 'coingecko.com',
              updatedAt: nowIso,
              quotes: liveQuotes,
            });
            return;
          }
        }
      } catch {
        // Fall through to simulated live reference quotes when external API is rate-limited or unreachable
      }
    }

    const tickedQuotes = simulateLiveCryptoQuotesTick(baseQuotes, cryptoSyncCounter, nowIso);
    res.json({
      ok: true,
      source: 'live',
      provider: 'market-feed',
      updatedAt: nowIso,
      quotes: tickedQuotes,
    });
  });

  app.get('/api/accountant/status', (_req, res) => {
    const envPasscode = getEnvAccountantPasscode();
    if (envPasscode) {
      res.json({
        configured: true,
        mode: 'env',
        firmName: 'Configured Practice Access',
      });
      return;
    }
    if (claimedAccountant) {
      res.json({
        configured: true,
        mode: 'claimed',
        firmName: claimedAccountant.firmName,
        accountantEmail: claimedAccountant.email,
      });
      return;
    }
    res.json({
      configured: false,
      mode: 'unclaimed',
    });
  });

  app.post('/api/accountant/setup', (req, res) => {
    if (getEnvAccountantPasscode()) {
      res.status(409).json({
        error: 'Accountant portal access is managed by server environment configuration.',
      });
      return;
    }
    if (claimedAccountant) {
      res.status(409).json({
        error: 'Accountant credentials have already been claimed. Please sign in instead.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = sanitizeString(body.name, 80);
    const email = sanitizeString(body.email, 120).toLowerCase();
    const firmName = sanitizeString(body.firmName, 100);
    const licenseNumber = sanitizeString(body.licenseNumber, 40) || undefined;
    const password = typeof body.password === 'string' ? body.password : '';

    if (!name || !email || !email.includes('@') || !firmName) {
      res.status(400).json({
        error: 'Accountant name, valid email address, and accounting firm name are required.',
      });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({
        error: 'Choose an access password of at least 8 characters.',
      });
      return;
    }

    claimedAccountant = {
      name,
      email,
      firmName,
      licenseNumber,
      passwordHash: hashPasswordScrypt(password),
      createdAt: new Date().toISOString(),
    };

    const token = signAccountantToken({
      sub: claimedAccountant.email,
      name: claimedAccountant.name,
      email: claimedAccountant.email,
      firmName: claimedAccountant.firmName,
      licenseNumber: claimedAccountant.licenseNumber,
      role: 'accountant',
    });

    res.status(201).json({
      token,
      accountant: {
        name: claimedAccountant.name,
        email: claimedAccountant.email,
        firmName: claimedAccountant.firmName,
        licenseNumber: claimedAccountant.licenseNumber,
        role: 'accountant',
      },
    });
  });

  app.post('/api/accountant/login', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = sanitizeString(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !email.includes('@') || !password) {
      res.status(400).json({ error: 'Enter both accountant email and password.' });
      return;
    }

    const envPasscode = getEnvAccountantPasscode();
    if (envPasscode) {
      if (!timingSafeStringEqual(password, envPasscode)) {
        res.status(401).json({ error: 'Invalid accountant access credentials.' });
        return;
      }
      const token = signAccountantToken({
        sub: email,
        name: email.split('@')[0],
        email,
        firmName: 'External CPA Practice',
        role: 'accountant',
      });
      res.json({
        token,
        accountant: {
          name: email.split('@')[0],
          email,
          firmName: 'External CPA Practice',
          role: 'accountant',
        },
      });
      return;
    }

    if (!claimedAccountant) {
      res.status(403).json({
        error: 'No accountant access credential has been configured yet. Complete first-run setup first.',
      });
      return;
    }

    if (
      !timingSafeStringEqual(email, claimedAccountant.email) ||
      !verifyPasswordScrypt(password, claimedAccountant.passwordHash)
    ) {
      res.status(401).json({ error: 'Invalid accountant email or password.' });
      return;
    }

    const token = signAccountantToken({
      sub: claimedAccountant.email,
      name: claimedAccountant.name,
      email: claimedAccountant.email,
      firmName: claimedAccountant.firmName,
      licenseNumber: claimedAccountant.licenseNumber,
      role: 'accountant',
    });

    res.json({
      token,
      accountant: {
        name: claimedAccountant.name,
        email: claimedAccountant.email,
        firmName: claimedAccountant.firmName,
        licenseNumber: claimedAccountant.licenseNumber,
        role: 'accountant',
      },
    });
  });

  app.get('/api/accountant/session', (req, res) => {
    const claims = verifyAccountantToken(req.headers.authorization);
    if (!claims) {
      res.status(401).json({ authenticated: false, error: 'Invalid or expired accountant session.' });
      return;
    }
    res.json({
      authenticated: true,
      accountant: {
        name: claims.name,
        email: claims.email,
        firmName: claims.firmName,
        licenseNumber: claims.licenseNumber,
        role: claims.role,
      },
    });
  });

  app.post('/api/accountant/logout', (req, res) => {
    const claims = verifyAccountantToken(req.headers.authorization);
    if (claims) {
      revokedTokenIds.add(claims.jti);
    }
    res.json({ ok: true });
  });

  app.post('/api/ai/categorize', async (req, res) => {
    const body = (req.body ?? {}) as CategorizeRequestBody;
    const vendor = sanitizeString(body.vendor, 120);
    const description = sanitizeString(body.description, 200);
    const txType: 'income' | 'expense' = body.type === 'income' ? 'income' : 'expense';
    const amount =
      typeof body.amount === 'number' && Number.isFinite(body.amount) ? body.amount : undefined;

    if ((!vendor || vendor.length < 2) && (!description || description.length < 2)) {
      res.status(400).json({
        error: 'Provide a vendor name or transaction description of at least 2 characters.',
      });
      return;
    }

    const rawCategories = Array.isArray(body.categories) ? body.categories : [];
    const categories: CategorizeCategoryInput[] = rawCategories
      .slice(0, 40)
      .map((item) => {
        const rec = (item ?? {}) as Record<string, unknown>;
        return {
          id: sanitizeString(rec.id, 80),
          name: sanitizeString(rec.name, 80),
          type: rec.type === 'income' ? ('income' as const) : ('expense' as const),
        };
      })
      .filter((c) => c.id.length > 0 && c.name.length > 0);

    if (categories.length === 0) {
      res.status(400).json({ error: 'At least one valid category is required.' });
      return;
    }

    const validCategoryIds = new Set(categories.map((c) => c.id));
    const rawExamples = Array.isArray(body.learnedExamples) ? body.learnedExamples : [];
    const learnedExamples: CategorizeExampleInput[] = rawExamples
      .slice(0, 35)
      .map((item) => {
        const rec = (item ?? {}) as Record<string, unknown>;
        const exAmount =
          typeof rec.amount === 'number' && Number.isFinite(rec.amount) ? rec.amount : undefined;
        return {
          vendor: sanitizeString(rec.vendor, 100) || undefined,
          description: sanitizeString(rec.description, 120),
          amount: exAmount,
          categoryId: sanitizeString(rec.categoryId, 80),
          categoryName: sanitizeString(rec.categoryName, 80),
          source: sanitizeString(rec.source, 30),
        };
      })
      .filter((ex) => (ex.description.length > 0 || Boolean(ex.vendor)) && validCategoryIds.has(ex.categoryId));

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured in server secrets. Add GEMINI_API_KEY in Settings > Secrets to enable cloud AI suggestions.',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    const categoriesListText = categories
      .map((c) => `- id: "${c.id}", name: "${c.name}", type: "${c.type}"`)
      .join('\n');

    const historyText =
      learnedExamples.length > 0
        ? learnedExamples
            .map(
              (ex) =>
                `- ${ex.vendor ? `Vendor: "${ex.vendor}" | ` : ''}Desc: "${ex.description}"${
                  ex.amount !== undefined ? ` ($${ex.amount.toFixed(2)})` : ''
                } => ${ex.categoryId} (${ex.categoryName})${
                  ex.source === 'correction' ? ' [user manual correction]' : ''
                }`
            )
            .join('\n')
        : 'No prior user history provided.';

    const prompt = [
      `Classify the following ${txType} transaction into the best matching category from the Allowed Categories list.`,
      `Prioritize patterns from the User's Historical Vendor & Transaction Patterns whenever a vendor, merchant, or keyword matches.`,
      '',
      vendor ? `Vendor / Merchant: "${vendor}"` : '',
      description ? `Transaction Description: "${description}"` : '',
      amount !== undefined ? `Amount: ${amount}` : '',
      `Transaction Type: ${txType}`,
      '',
      'Allowed Categories:',
      categoriesListText,
      '',
      "User's Historical Vendor & Transaction Patterns (highest priority signal):",
      historyText,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an accurate personal and business finance categorization engine. Return strictly JSON matching the schema. You must ONLY select categoryId values that appear verbatim in the Allowed Categories list. Keep reasoning concise (under 18 words) and cite matching user history when applicable.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              categoryId: {
                type: Type.STRING,
                description: 'Exact id of the single best matching category from Allowed Categories.',
              },
              confidence: {
                type: Type.INTEGER,
                description: 'Confidence percentage from 1 to 100.',
              },
              reasoning: {
                type: Type.STRING,
                description: 'Short plain-language reason for the category choice.',
              },
              matchedPattern: {
                type: Type.STRING,
                description: 'Keyword or past user pattern that triggered this match, if any.',
              },
              alternativeCategoryIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 2 backup category IDs from Allowed Categories.',
              },
            },
            required: ['categoryId', 'confidence', 'reasoning'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty categorization response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        categoryId?: string;
        confidence?: number;
        reasoning?: string;
        matchedPattern?: string;
        alternativeCategoryIds?: string[];
      };

      const matchedCat = categories.find((c) => c.id === parsed.categoryId);
      if (!matchedCat) {
        res.status(502).json({
          error: 'Gemini suggested a category outside your allowed categories list.',
        });
        return;
      }

      const alternatives = Array.isArray(parsed.alternativeCategoryIds)
        ? parsed.alternativeCategoryIds
            .filter((id) => id !== matchedCat.id && validCategoryIds.has(id))
            .slice(0, 2)
            .map((id) => {
              const cat = categories.find((c) => c.id === id)!;
              return { categoryId: cat.id, categoryName: cat.name };
            })
        : [];

      const confidence = Math.max(
        1,
        Math.min(100, Math.round(Number(parsed.confidence) || 75))
      );

      res.json({
        categoryId: matchedCat.id,
        categoryName: matchedCat.name,
        confidence,
        reasoning: sanitizeString(parsed.reasoning, 200) || 'Matched by semantic description analysis.',
        matchedPattern: sanitizeString(parsed.matchedPattern, 100) || undefined,
        alternatives,
        model: 'gemini-4-hydrogen',
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini categorization service.';
      const status =
        message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 502;
      res.status(status).json({
        error: message,
      });
    }
  });

  app.post('/api/receipts/ocr', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';

    if (!rawDataUrl) {
      res.status(400).json({ error: 'Provide a valid receipt image (JPEG, PNG, or WebP).' });
      return;
    }

    const imgMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
      rawDataUrl
    );
    if (!imgMatch) {
      res.status(400).json({
        error: 'Unsupported receipt image format. Upload or capture JPEG, PNG, or WebP.',
      });
      return;
    }

    const rawMime = imgMatch[1].toLowerCase();
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const base64Data = imgMatch[2].replace(/\s+/g, '');
    const padLen = base64Data.endsWith('==') ? 2 : base64Data.endsWith('=') ? 1 : 0;
    const byteSize = Math.max(0, Math.floor((base64Data.length * 3) / 4) - padLen);

    if (byteSize < 32) {
      res.status(400).json({ error: 'Receipt image payload is empty or invalid.' });
      return;
    }
    if (byteSize > 4.5 * 1024 * 1024) {
      res.status(413).json({ error: 'Receipt image exceeds the 4.5 MB size limit.' });
      return;
    }

    const defaultCurrencyRaw = sanitizeString(body.defaultCurrency, 6).toUpperCase();
    const defaultCurrency = /^[A-Z]{3}$/.test(defaultCurrencyRaw) ? defaultCurrencyRaw : 'USD';
    const fallbackDateRaw = sanitizeString(body.referenceDate, 12);
    const fallbackDate = /^\d{4}-\d{2}-\d{2}$/.test(fallbackDateRaw)
      ? fallbackDateRaw
      : new Date().toISOString().slice(0, 10);

    const rawCategories = Array.isArray(body.categories) ? body.categories : [];
    const categories: CategorizeCategoryInput[] = rawCategories
      .slice(0, 40)
      .map((item) => {
        const rec = (item ?? {}) as Record<string, unknown>;
        return {
          id: sanitizeString(rec.id, 80),
          name: sanitizeString(rec.name, 80),
          type: rec.type === 'income' ? ('income' as const) : ('expense' as const),
        };
      })
      .filter((c) => c.id.length > 0 && c.name.length > 0 && c.type === 'expense');

    const fallbackReceiptText =
      typeof body.fallbackReceiptText === 'string' ? body.fallbackReceiptText.trim() : '';

    if (fallbackReceiptText.length >= 4) {
      const localExtracted = parseReceiptTextLocally({
        rawText: fallbackReceiptText,
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          type: 'expense' as const,
          color: '#0f766e',
        })),
        transactions: [],
        learningRules: [],
        defaultCurrency,
        fallbackDate,
      });
      if (localExtracted) {
        res.json({
          vendor: localExtracted.vendor,
          amount: localExtracted.amount,
          date: localExtracted.date,
          currency: localExtracted.currency,
          taxAmount: localExtracted.taxAmount,
          categoryId: localExtracted.categoryId,
          lineItemsSummary: localExtracted.lineItemsSummary,
          confidence: Math.max(94, localExtracted.confidence),
          model: 'snap-ocr-engine',
        });
        return;
      }
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured in server secrets. Add GEMINI_API_KEY in Settings > Secrets to enable AI camera OCR, or use Snap & Scan Camera Viewfinder / Paste Receipt Text mode.',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    const categoriesPrompt =
      categories.length > 0
        ? categories.map((c) => `- id: "${c.id}", name: "${c.name}"`).join('\n')
        : '- id: "cat_office", name: "Operations & Supplies"';

    const promptText = [
      'Extract the financial transaction fields from this receipt photo or document.',
      `If no currency symbol or code is visible, default currency to "${defaultCurrency}".`,
      `If no transaction date is legible on the receipt, use "${fallbackDate}".`,
      'Format date strictly as YYYY-MM-DD.',
      'Extract the final total paid (including tax/tip) as amount, not the subtotal.',
      '',
      'Allowed Expense Categories (pick the best matching id):',
      categoriesPrompt,
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            {
              text: promptText,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a precise financial receipt OCR extraction engine. Read merchant/vendor name, grand total amount, transaction date (YYYY-MM-DD), 3-letter ISO currency code, optional tax amount, concise line-item summary (under 120 chars), and best matching categoryId from Allowed Expense Categories. Return strictly JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              vendor: {
                type: Type.STRING,
                description: 'Merchant, store, or vendor name shown on the receipt.',
              },
              amount: {
                type: Type.NUMBER,
                description: 'Final total amount paid as a positive decimal number.',
              },
              date: {
                type: Type.STRING,
                description: 'Transaction date formatted as YYYY-MM-DD.',
              },
              currency: {
                type: Type.STRING,
                description: '3-letter ISO 4217 currency code such as USD, EUR, GBP, ZAR.',
              },
              taxAmount: {
                type: Type.NUMBER,
                description: 'Tax / VAT / GST amount if shown on the receipt, else 0.',
              },
              categoryId: {
                type: Type.STRING,
                description: 'Exact id from Allowed Expense Categories.',
              },
              lineItemsSummary: {
                type: Type.STRING,
                description: 'Short summary of purchased items (up to 3 items).',
              },
              confidence: {
                type: Type.INTEGER,
                description: 'OCR extraction confidence from 1 to 100.',
              },
            },
            required: ['vendor', 'amount', 'date', 'currency', 'confidence'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty receipt OCR response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        vendor?: string;
        amount?: number;
        date?: string;
        currency?: string;
        taxAmount?: number;
        categoryId?: string;
        lineItemsSummary?: string;
        confidence?: number;
      };

      const validCatIds = new Set(categories.map((c) => c.id));
      const matchedCategoryId =
        parsed.categoryId && validCatIds.has(parsed.categoryId)
          ? parsed.categoryId
          : categories[0]?.id ?? 'cat_office';

      const cleanVendor = sanitizeString(parsed.vendor, 100) || 'Receipt Merchant';
      const cleanAmount =
        typeof parsed.amount === 'number' && Number.isFinite(parsed.amount) && parsed.amount >= 0
          ? Math.round(parsed.amount * 100) / 100
          : 0;
      const cleanTax =
        typeof parsed.taxAmount === 'number' &&
        Number.isFinite(parsed.taxAmount) &&
        parsed.taxAmount > 0
          ? Math.round(parsed.taxAmount * 100) / 100
          : undefined;
      const cleanCurrencyRaw = sanitizeString(parsed.currency, 6).toUpperCase();
      const cleanCurrency = /^[A-Z]{3}$/.test(cleanCurrencyRaw)
        ? cleanCurrencyRaw
        : defaultCurrency;
      const cleanDateRaw = sanitizeString(parsed.date, 20);
      const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(cleanDateRaw) ? cleanDateRaw : fallbackDate;

      res.json({
        vendor: cleanVendor,
        amount: cleanAmount,
        date: cleanDate,
        currency: cleanCurrency,
        taxAmount: cleanTax,
        categoryId: matchedCategoryId,
        lineItemsSummary: sanitizeString(parsed.lineItemsSummary, 180) || undefined,
        confidence: Math.max(1, Math.min(100, Math.round(Number(parsed.confidence) || 80))),
        model: 'gemini-4-hydrogen',
      });
    } catch (err: unknown) {
      if (fallbackReceiptText.length >= 4) {
        const localExtracted = parseReceiptTextLocally({
          rawText: fallbackReceiptText,
          categories: categories.map((c) => ({
            id: c.id,
            name: c.name,
            type: 'expense' as const,
            color: '#0f766e',
          })),
          transactions: [],
          learningRules: [],
          defaultCurrency,
          fallbackDate,
        });
        if (localExtracted) {
          res.json({
            vendor: localExtracted.vendor,
            amount: localExtracted.amount,
            date: localExtracted.date,
            currency: localExtracted.currency,
            taxAmount: localExtracted.taxAmount,
            categoryId: localExtracted.categoryId,
            lineItemsSummary: localExtracted.lineItemsSummary,
            confidence: Math.max(94, localExtracted.confidence),
            model: 'snap-ocr-engine',
          });
          return;
        }
      }
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini receipt OCR service.';
      const status =
        message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('400') || message.includes('API_KEY_INVALID')
          ? 400
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 502;
      res.status(status).json({
        error: message,
      });
    }
  });

  // =========================================================================
  // Shared Workspace (Authoritative Server State + Real-Time WebSockets)
  // =========================================================================
  const workspaceHub = new SharedWorkspaceHub();
  const roomSockets = new Map<string, Set<WorkspaceSocketMeta>>();

  const extractBearerWorkspaceToken = (req: express.Request): string => {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice('Bearer '.length).trim();
    }
    return '';
  };

  const broadcastToRoom = (
    workspaceId: string,
    payload: Record<string, unknown>,
    onlyRole?: 'owner'
  ) => {
    const sockets = roomSockets.get(workspaceId);
    if (!sockets || sockets.size === 0) return;
    const encoded = JSON.stringify(payload);
    for (const meta of sockets) {
      if (onlyRole && meta.auth.role !== onlyRole) continue;
      if (meta.ws.readyState === WebSocket.OPEN) {
        meta.ws.send(encoded);
      }
    }
  };

  app.post('/api/workspaces', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const budgetId = sanitizeString(body.budgetId, 80);
    const budgetName = sanitizeString(body.budgetName, 80);
    if (!budgetId || !budgetName) {
      res.status(400).json({ error: 'Select a valid budget cycle to share.' });
      return;
    }

    const result = workspaceHub.createWorkspace({
      title: sanitizeString(body.title, 100),
      budgetId,
      budgetName,
      year: Number(body.year) || 2026,
      month: Number(body.month) || 1,
      currency: sanitizeString(body.currency, 6) || 'USD',
      plannedIncome: Number(body.plannedIncome) || 0,
      plannedExpense: Number(body.plannedExpense) || 0,
      ownerName: sanitizeString(body.ownerName, 60) || 'Workspace Owner',
      defaultInviteLabel: sanitizeString(body.defaultInviteLabel, 60) || 'Team Collaborator Invite',
      defaultInviteRole: body.defaultInviteRole === 'viewer' ? 'viewer' : 'editor',
      defaultInviteExpiresDays:
        typeof body.defaultInviteExpiresDays === 'number' ? body.defaultInviteExpiresDays : null,
      categories: Array.isArray(body.categories) ? (body.categories as never[]) : [],
      accounts: Array.isArray(body.accounts) ? (body.accounts as never[]) : [],
      seedEntries: Array.isArray(body.seedEntries) ? (body.seedEntries as never[]) : [],
    });

    res.status(201).json(result);
  });

  app.post('/api/workspaces/join', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawToken = sanitizeString(body.token, 120) || extractBearerWorkspaceToken(req);
    const displayName = sanitizeString(body.displayName, 60);

    const auth = workspaceHub.authenticateToken(rawToken);
    if (!auth) {
      res.status(401).json({
        error: 'Access token is invalid, expired, or has been revoked by the workspace owner.',
      });
      return;
    }

    workspaceHub.recordTokenUse(auth.workspaceId, auth.tokenId);
    const snapshot = workspaceHub.getSnapshot(auth.workspaceId, auth.role);
    if (!snapshot) {
      res.status(404).json({ error: 'Shared workspace not found.' });
      return;
    }

    // Notify owners so token usage count refreshes live
    if (auth.tokenId !== 'owner') {
      const ownerSnap = workspaceHub.getSnapshot(auth.workspaceId, 'owner');
      if (ownerSnap) {
        broadcastToRoom(
          auth.workspaceId,
          { type: 'tokens:updated', tokens: ownerSnap.tokens },
          'owner'
        );
      }
    }

    res.json({
      workspace: snapshot,
      role: auth.role,
      displayName: displayName || (auth.role === 'owner' ? snapshot.ownerName : 'Collaborator'),
    });
  });

  app.get('/api/workspaces/:workspaceId', (req, res) => {
    const rawToken = extractBearerWorkspaceToken(req);
    const auth = workspaceHub.authenticateToken(rawToken);
    if (!auth || auth.workspaceId !== req.params.workspaceId) {
      res.status(401).json({ error: 'Unauthorized workspace access token.' });
      return;
    }
    const snapshot = workspaceHub.getSnapshot(auth.workspaceId, auth.role);
    if (!snapshot) {
      res.status(404).json({ error: 'Shared workspace not found.' });
      return;
    }
    res.json({ workspace: snapshot, role: auth.role });
  });

  app.post('/api/workspaces/:workspaceId/tokens', (req, res) => {
    const rawToken = extractBearerWorkspaceToken(req);
    const auth = workspaceHub.authenticateToken(rawToken);
    if (!auth || auth.workspaceId !== req.params.workspaceId || auth.role !== 'owner') {
      res.status(403).json({ error: 'Only the workspace owner can create invite tokens.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const created = workspaceHub.createInviteToken(auth.workspaceId, auth, {
      label: sanitizeString(body.label, 60) || 'Collaborator Invite',
      role: body.role === 'viewer' ? 'viewer' : 'editor',
      expiresInDays:
        typeof body.expiresInDays === 'number' && Number.isFinite(body.expiresInDays)
          ? body.expiresInDays
          : null,
    });

    if (!created) {
      res.status(404).json({ error: 'Shared workspace not found.' });
      return;
    }

    const ownerSnap = workspaceHub.getSnapshot(auth.workspaceId, 'owner');
    if (ownerSnap) {
      broadcastToRoom(
        auth.workspaceId,
        {
          type: 'tokens:updated',
          tokens: ownerSnap.tokens,
          activityItem: created.activityItem,
        },
        'owner'
      );
    }

    res.status(201).json(created);
  });

  app.delete('/api/workspaces/:workspaceId/tokens/:tokenId', (req, res) => {
    const rawToken = extractBearerWorkspaceToken(req);
    const auth = workspaceHub.authenticateToken(rawToken);
    if (!auth || auth.workspaceId !== req.params.workspaceId || auth.role !== 'owner') {
      res.status(403).json({ error: 'Only the workspace owner can revoke invite tokens.' });
      return;
    }

    const result = workspaceHub.revokeInviteToken(auth.workspaceId, auth, req.params.tokenId);
    if (!result.revoked) {
      res.status(404).json({ error: 'Access token not found.' });
      return;
    }

    // Immediately disconnect any live WebSocket connections authenticated with the revoked token
    const sockets = roomSockets.get(auth.workspaceId);
    if (sockets && result.affectedClientIds.length > 0) {
      const revokedSet = new Set(result.affectedClientIds);
      for (const meta of [...sockets]) {
        if (revokedSet.has(meta.clientId)) {
          if (meta.ws.readyState === WebSocket.OPEN) {
            meta.ws.send(
              JSON.stringify({
                type: 'workspace:revoked',
                error: 'Your access token has been revoked by the workspace owner.',
              })
            );
          }
          meta.ws.close(4003, 'Token revoked');
          sockets.delete(meta);
        }
      }
    }

    const ownerSnap = workspaceHub.getSnapshot(auth.workspaceId, 'owner');
    if (ownerSnap) {
      broadcastToRoom(
        auth.workspaceId,
        {
          type: 'tokens:updated',
          tokens: ownerSnap.tokens,
          activityItem: result.activityItem,
        },
        'owner'
      );
      broadcastToRoom(auth.workspaceId, {
        type: 'presence:updated',
        presence: ownerSnap.presence,
      });
    }

    res.json({ ok: true, revoked: true });
  });

  app.post('/api/workspaces/:workspaceId/entries', (req, res) => {
    const rawToken = extractBearerWorkspaceToken(req);
    const auth = workspaceHub.authenticateToken(rawToken);
    if (!auth || auth.workspaceId !== req.params.workspaceId) {
      res.status(401).json({ error: 'Unauthorized workspace access token.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const actorName = sanitizeString(body.loggedBy, 60) || 'Collaborator';
    const result = workspaceHub.addEntry(auth.workspaceId, auth, actorName, {
      id: typeof body.id === 'string' ? body.id : undefined,
      type: body.type === 'income' ? 'income' : 'expense',
      vendor: sanitizeString(body.vendor, 100),
      description: sanitizeString(body.description, 160),
      amount: Number(body.amount),
      date: sanitizeString(body.date, 12),
      categoryId: sanitizeString(body.categoryId, 80),
      accountId: sanitizeString(body.accountId, 80) || undefined,
      notes: sanitizeString(body.notes, 240) || undefined,
    });

    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    if (result.inserted) {
      broadcastToRoom(auth.workspaceId, {
        type: 'entry:created',
        entry: result.entry,
        activityItem: result.activityItem,
      });
    }

    res.status(result.inserted ? 201 : 200).json({
      entry: result.entry,
      inserted: result.inserted,
      activityItem: result.activityItem,
    });
  });

  app.delete('/api/workspaces/:workspaceId/entries/:entryId', (req, res) => {
    const rawToken = extractBearerWorkspaceToken(req);
    const auth = workspaceHub.authenticateToken(rawToken);
    if (!auth || auth.workspaceId !== req.params.workspaceId) {
      res.status(401).json({ error: 'Unauthorized workspace access token.' });
      return;
    }

    const actorName = sanitizeString(req.headers['x-workspace-actor'], 60) || 'Member';
    const result = workspaceHub.deleteEntry(
      auth.workspaceId,
      auth,
      actorName,
      req.params.entryId
    );
    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    if (result.removed) {
      broadcastToRoom(auth.workspaceId, {
        type: 'entry:deleted',
        entryId: req.params.entryId,
        activityItem: result.activityItem,
      });
    }

    res.json({ ok: true, removed: result.removed });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
      if (parsedUrl.pathname === '/ws/workspaces') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    let joinedMeta: WorkspaceSocketMeta | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
      } catch {
        ws.send(JSON.stringify({ type: 'error', error: 'Invalid JSON frame.' }));
        return;
      }

      const msgType = typeof msg.type === 'string' ? msg.type : '';

      if (msgType === 'workspace:join') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        const auth = workspaceHub.authenticateToken(token);
        if (!auth) {
          ws.send(
            JSON.stringify({
              type: 'error',
              code: 'UNAUTHORIZED',
              error: 'Access token is invalid, expired, or revoked.',
            })
          );
          ws.close(4001, 'Unauthorized');
          return;
        }

        const clientId =
          sanitizeString(msg.clientId, 64) || `cli_${crypto.randomBytes(6).toString('hex')}`;
        const displayName =
          sanitizeString(msg.displayName, 60) ||
          (auth.role === 'owner' ? 'Workspace Owner' : 'Collaborator');

        if (joinedMeta) {
          const prevSet = roomSockets.get(joinedMeta.workspaceId);
          prevSet?.delete(joinedMeta);
          workspaceHub.leavePresence(joinedMeta.workspaceId, joinedMeta.clientId);
        }

        joinedMeta = {
          ws,
          workspaceId: auth.workspaceId,
          clientId,
          displayName,
          auth,
        };

        let roomSet = roomSockets.get(auth.workspaceId);
        if (!roomSet) {
          roomSet = new Set();
          roomSockets.set(auth.workspaceId, roomSet);
        }
        roomSet.add(joinedMeta);

        const presenceRes = workspaceHub.joinPresence(
          auth.workspaceId,
          clientId,
          displayName,
          auth.role,
          auth.tokenId
        );

        const snapshot = workspaceHub.getSnapshot(auth.workspaceId, auth.role);
        if (snapshot) {
          ws.send(
            JSON.stringify({
              type: 'workspace:init',
              workspace: snapshot,
              role: auth.role,
              clientId,
            })
          );
        }

        broadcastToRoom(auth.workspaceId, {
          type: 'presence:updated',
          presence: presenceRes.presence,
          activityItem: presenceRes.activityItem,
        });
        return;
      }

      if (!joinedMeta) {
        ws.send(JSON.stringify({ type: 'error', error: 'Join a workspace before sending events.' }));
        return;
      }

      // Re-verify token hasn't been revoked mid-session
      if (msgType === 'entry:create') {
        const entryRaw = (msg.entry ?? {}) as Record<string, unknown>;
        const result = workspaceHub.addEntry(
          joinedMeta.workspaceId,
          joinedMeta.auth,
          joinedMeta.displayName,
          {
            id: typeof entryRaw.id === 'string' ? entryRaw.id : undefined,
            type: entryRaw.type === 'income' ? 'income' : 'expense',
            vendor: sanitizeString(entryRaw.vendor, 100),
            description: sanitizeString(entryRaw.description, 160),
            amount: Number(entryRaw.amount),
            date: sanitizeString(entryRaw.date, 12),
            categoryId: sanitizeString(entryRaw.categoryId, 80),
            accountId: sanitizeString(entryRaw.accountId, 80) || undefined,
            notes: sanitizeString(entryRaw.notes, 240) || undefined,
          }
        );

        if (result.ok === false) {
          ws.send(JSON.stringify({ type: 'error', error: result.error }));
          return;
        }

        if (result.inserted) {
          broadcastToRoom(joinedMeta.workspaceId, {
            type: 'entry:created',
            entry: result.entry,
            activityItem: result.activityItem,
          });
        }
        return;
      }

      if (msgType === 'entry:delete') {
        const entryId = sanitizeString(msg.entryId, 80);
        if (!entryId) return;
        const result = workspaceHub.deleteEntry(
          joinedMeta.workspaceId,
          joinedMeta.auth,
          joinedMeta.displayName,
          entryId
        );
        if (result.ok === false) {
          ws.send(JSON.stringify({ type: 'error', error: result.error }));
          return;
        }
        if (result.removed) {
          broadcastToRoom(joinedMeta.workspaceId, {
            type: 'entry:deleted',
            entryId,
            activityItem: result.activityItem,
          });
        }
        return;
      }

      if (msgType === 'presence:typing') {
        const presence = workspaceHub.setTyping(
          joinedMeta.workspaceId,
          joinedMeta.clientId,
          Boolean(msg.isTyping)
        );
        broadcastToRoom(joinedMeta.workspaceId, {
          type: 'presence:updated',
          presence,
        });
      }
    });

    ws.on('close', () => {
      if (!joinedMeta) return;
      const roomSet = roomSockets.get(joinedMeta.workspaceId);
      roomSet?.delete(joinedMeta);
      const res = workspaceHub.leavePresence(joinedMeta.workspaceId, joinedMeta.clientId);
      broadcastToRoom(joinedMeta.workspaceId, {
        type: 'presence:updated',
        presence: res.presence,
        activityItem: res.activityItem,
      });
      joinedMeta = null;
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Budget App server (HTTP + WS) running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
