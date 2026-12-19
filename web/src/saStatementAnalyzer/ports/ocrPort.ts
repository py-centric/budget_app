// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {
  type ParsedStatementResult,
  parseBankStatementText,
} from '../parsers.ts';

export interface OcrProgressUpdate {
  stage: 'initializing' | 'rendering-pdf' | 'recognizing' | 'complete';
  progressPct: number;
  detail: string;
}

export interface StatementExtractionInput {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  forcePdfOcr?: boolean;
  onProgress?: (update: OcrProgressUpdate) => void;
}

export interface StatementExtractionResult {
  text: string;
  usedOcr: boolean;
  parsed: ParsedStatementResult;
}

/**
 * Pure non-DOM statement OCR / text extraction port.
 * Implementations bind PaddleOCR, docTR, Tesseract 5, or pdfjs-dist without
 * coupling domain logic to browser File/HTMLCanvasElement globals.
 */
export interface StatementOcrPort {
  readonly engineId: string;
  extractStatement(
    input: StatementExtractionInput,
  ): Promise<StatementExtractionResult>;
}

/**
 * Pure text/CSV/OFX passthrough extractor for Node tests and digital statement ingestion.
 */
export function createTextStatementExtractor(): StatementOcrPort {
  return {
    engineId: 'zarvault-text-statement-parser-v1',
    async extractStatement(
      input: StatementExtractionInput,
    ): Promise<StatementExtractionResult> {
      input.onProgress?.({
        stage: 'initializing',
        progressPct: 10,
        detail: `Decoding ${input.filename}...`,
      });
      const text = new TextDecoder().decode(input.bytes);
      const parsed = parseBankStatementText(text, {filename: input.filename});
      input.onProgress?.({
        stage: 'complete',
        progressPct: 100,
        detail: `Parsed ${parsed.transactions.length} rows from ${parsed.detectedBank}.`,
      });
      return {
        text,
        usedOcr: false,
        parsed,
      };
    },
  };
}
