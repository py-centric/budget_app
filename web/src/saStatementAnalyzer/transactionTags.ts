// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault.
import {absCents} from './money.ts';
import type {Transaction} from './types.ts';

export const STARTER_TAG_SUGGESTIONS = [
  '#tax-deductible',
  '#travel',
  '#reimbursable',
  '#medical-aid',
  '#client-expense',
  '#vat-claim',
] as const;

export interface TagCatalogEntry {
  tag: string;
  count: number;
  debitTotalCents: bigint;
  creditTotalCents: bigint;
}

/**
 * Normalizes a user-provided label into a canonical `#kebab-case` tag
 * (e.g. "Tax Deductible" -> "#tax-deductible", "#Travel!" -> "#travel").
 * Returns null if fewer than 2 alphanumeric characters remain.
 */
export function normalizeTransactionTag(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const stripped = raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/[\s_/]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const alnumCount = stripped.replace(/-/g, '').length;
  if (alnumCount < 2) return null;

  const bounded = stripped.slice(0, 28).replace(/-$/g, '');
  return `#${bounded}`;
}

export function normalizeTagList(tags?: readonly string[]): string[] {
  if (!Array.isArray(tags) || tags.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of tags) {
    const norm = normalizeTransactionTag(item);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      result.push(norm);
    }
  }
  return result;
}

export function addTagToTransactionList(
  existing: readonly string[] | undefined,
  rawNewTag: string,
): string[] {
  const norm = normalizeTransactionTag(rawNewTag);
  const base = normalizeTagList(existing);
  if (!norm || base.includes(norm)) return base;
  return [...base, norm];
}

export function removeTagFromTransactionList(
  existing: readonly string[] | undefined,
  tagToRemove: string,
): string[] {
  const norm = normalizeTransactionTag(tagToRemove);
  const base = normalizeTagList(existing);
  if (!norm) return base;
  return base.filter((t) => t !== norm);
}

export function collectTransactionTagCatalog(
  transactions: readonly Transaction[],
): TagCatalogEntry[] {
  const map = new Map<string, TagCatalogEntry>();

  for (const tx of transactions) {
    const tags = normalizeTagList(tx.tags);
    for (const tag of tags) {
      const current = map.get(tag) ?? {
        tag,
        count: 0,
        debitTotalCents: 0n,
        creditTotalCents: 0n,
      };
      current.count += 1;
      if (tx.amountCents < 0n) {
        current.debitTotalCents += absCents(tx.amountCents);
      } else {
        current.creditTotalCents += tx.amountCents;
      }
      map.set(tag, current);
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    const volA = a.debitTotalCents + a.creditTotalCents;
    const volB = b.debitTotalCents + b.creditTotalCents;
    if (volB !== volA) return volB > volA ? 1 : -1;
    return a.tag.localeCompare(b.tag);
  });
}

/**
 * Assigns realistic initial user tags to select seed transactions so
 * '#tax-deductible', '#travel', '#medical-aid', and '#client-expense'
 * workflows work out-of-the-box while leaving most ledger rows untagged.
 */
export function inferInitialSeedTags(
  description: string,
  accountId: string,
): string[] {
  const upper = description.toUpperCase();
  const tags: string[] = [];

  if (
    upper.includes('XERO ACCOUNTING') ||
    upper.includes('MICROSOFT 365') ||
    upper.includes('SARS EFILING') ||
    upper.includes('WORKSTATION UPGRADE')
  ) {
    tags.push('#tax-deductible');
  }

  if (upper.includes('VAT201') || upper.includes('WORKSTATION UPGRADE')) {
    tags.push('#vat-claim');
  }

  if (
    upper.includes('FLYSAFEAIR') ||
    upper.includes('GAUTRAIN') ||
    upper.includes('LONDON POS') ||
    upper.includes('DUBAI POS')
  ) {
    tags.push('#travel');
  }

  if (
    upper.includes('CLIENT VISIT') ||
    (accountId === 'acc-sbsa-business' && upper.includes('FLYSAFEAIR'))
  ) {
    tags.push('#client-expense');
  }

  if (
    upper.includes('DISCOVERY HEALTH') ||
    upper.includes('DIS-CHEM PHARMACY')
  ) {
    tags.push('#medical-aid');
  }

  return normalizeTagList(tags);
}
