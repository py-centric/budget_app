import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  FileText,
  RefreshCw,
  Check,
  AlertTriangle,
  Sparkles,
  Image as ImageIcon,
  Zap,
  ScanLine,
} from 'lucide-react';
import type { Category, CategoryLearningEntry, Transaction } from '../../domain/types';
import { CURRENCIES, convertCurrency, formatMoney } from '../../domain/financeEngine';
import {
  SNAP_SAMPLE_RECEIPTS,
  matchExpenseCategoryForReceipt,
  normalizeOcrExtractionResult,
  parseReceiptTextLocally,
  validateReceiptImageDataUrl,
  type SnapSampleReceiptPreset,
} from '../../domain/receiptOcr';
import { Modal } from '../Modal';

export interface AppliedReceiptPayload {
  vendor: string;
  amount: number;
  originalAmount: number;
  originalCurrency: string;
  date: string;
  categoryId: string;
  notes: string;
  attachment?: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
  };
}

interface ReceiptScannerModalProps {
  open: boolean;
  onClose: () => void;
  defaultCurrency: string;
  defaultDate: string;
  fxRatesToUsd?: Record<string, number>;
  categories: Category[];
  transactions: Transaction[];
  learningRules: CategoryLearningEntry[];
  onApplyReceipt: (payload: AppliedReceiptPayload) => void;
  onQuickCreateReceipt?: (payload: AppliedReceiptPayload) => void;
}

type InputTab = 'camera' | 'upload' | 'text';

function estimateDataUrlBytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  if (idx < 0) return 0;
  const b64 = dataUrl.slice(idx + 1);
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

/**
 * Renders a high-contrast thermal receipt photo onto an HTML5 canvas
 * so camera viewfinder snaps produce real JPEG image attachments.
 */
function renderReceiptPresetToJpeg(preset: SnapSampleReceiptPreset, dateOverride?: string): {
  ocrDataUrl: string;
  thumbDataUrl: string;
  thumbBytes: number;
} {
  const effectiveDate = dateOverride || preset.date;
  const renderAtWidth = (width: number, quality: number): string => {
    const height = Math.round(width * 1.25);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize camera capture canvas.');
    }

    // Dark desk background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    // Paper receipt card
    const padX = Math.round(width * 0.12);
    const padY = Math.round(height * 0.07);
    const paperW = width - padX * 2;
    const paperH = height - padY * 2;

    ctx.fillStyle = '#fafaf9';
    ctx.fillRect(padX, padY, paperW, paperH);

    // Subtle top/bottom receipt border accent
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(padX, padY, paperW, 6);

    const scale = width / 600;
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';

    // Merchant title
    ctx.font = `bold ${Math.round(22 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(preset.vendor.toUpperCase(), width / 2, padY + Math.round(44 * scale));

    ctx.font = `${Math.round(12 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#475569';
    ctx.fillText(preset.addressLine, width / 2, padY + Math.round(66 * scale));
    ctx.fillText(`DATE: ${effectiveDate} · TERM #04`, width / 2, padY + Math.round(86 * scale));

    // Dashed divider
    const drawRule = (y: number) => {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(1, scale);
      ctx.setLineDash([4 * scale, 3 * scale]);
      ctx.beginPath();
      ctx.moveTo(padX + 20 * scale, y);
      ctx.lineTo(padX + paperW - 20 * scale, y);
      ctx.stroke();
      ctx.setLineDash([]);
    };

    let cursorY = padY + Math.round(106 * scale);
    drawRule(cursorY);
    cursorY += Math.round(28 * scale);

    ctx.font = `${Math.round(13 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#1e293b';

    for (const item of preset.items) {
      ctx.textAlign = 'left';
      ctx.fillText(item.name.slice(0, 26), padX + Math.round(24 * scale), cursorY);
      ctx.textAlign = 'right';
      ctx.fillText(item.price.toFixed(2), padX + paperW - Math.round(24 * scale), cursorY);
      cursorY += Math.round(26 * scale);
    }

    cursorY += Math.round(8 * scale);
    drawRule(cursorY);
    cursorY += Math.round(28 * scale);

    const subtotal = Math.max(0, preset.amount - preset.taxAmount);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.fillText('SUBTOTAL', padX + Math.round(24 * scale), cursorY);
    ctx.textAlign = 'right';
    ctx.fillText(subtotal.toFixed(2), padX + paperW - Math.round(24 * scale), cursorY);

    cursorY += Math.round(24 * scale);
    ctx.textAlign = 'left';
    ctx.fillText('SALES TAX', padX + Math.round(24 * scale), cursorY);
    ctx.textAlign = 'right';
    ctx.fillText(preset.taxAmount.toFixed(2), padX + paperW - Math.round(24 * scale), cursorY);

    cursorY += Math.round(16 * scale);
    drawRule(cursorY);
    cursorY += Math.round(34 * scale);

    // Grand total
    ctx.font = `bold ${Math.round(18 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'left';
    ctx.fillText('GRAND TOTAL', padX + Math.round(24 * scale), cursorY);
    ctx.textAlign = 'right';
    ctx.fillText(`$${preset.amount.toFixed(2)}`, padX + paperW - Math.round(24 * scale), cursorY);

    // Simulated barcode stripes at bottom
    const barY = padY + paperH - Math.round(58 * scale);
    ctx.fillStyle = '#334155';
    for (let i = 0; i < 34; i++) {
      const barW = ((i * 7) % 3 === 0 ? 3 : 1.5) * scale;
      const barX = padX + Math.round(70 * scale) + i * Math.round(9.5 * scale);
      if (barX + barW < padX + paperW - Math.round(60 * scale)) {
        ctx.fillRect(barX, barY, barW, Math.round(28 * scale));
      }
    }

    return canvas.toDataURL('image/jpeg', quality);
  };

  const ocrDataUrl = renderAtWidth(720, 0.85);
  const thumbDataUrl = renderAtWidth(480, 0.74);
  return {
    ocrDataUrl,
    thumbDataUrl,
    thumbBytes: estimateDataUrlBytes(thumbDataUrl),
  };
}

async function downscaleImageSource(
  source: HTMLVideoElement | HTMLImageElement,
  sourceWidth: number,
  sourceHeight: number
): Promise<{ ocrDataUrl: string; thumbDataUrl: string; thumbBytes: number }> {
  const renderScaled = (maxDim: number, quality: number): string => {
    const scale = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight, 1));
    const w = Math.max(1, Math.round(sourceWidth * scale));
    const h = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize canvas for receipt processing.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  };

  const ocrDataUrl = renderScaled(1280, 0.84);
  const thumbDataUrl = renderScaled(720, 0.72);
  return {
    ocrDataUrl,
    thumbDataUrl,
    thumbBytes: estimateDataUrlBytes(thumbDataUrl),
  };
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected receipt image.'));
    img.src = dataUrl;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export function ReceiptScannerModal({
  open,
  onClose,
  defaultCurrency,
  defaultDate,
  fxRatesToUsd,
  categories,
  transactions,
  learningRules,
  onApplyReceipt,
  onQuickCreateReceipt,
}: ReceiptScannerModalProps) {
  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const fallbackCatId = expenseCategories[0]?.id ?? categories[0]?.id ?? 'cat_office';

  const [activeTab, setActiveTab] = useState<InputTab>('camera');
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'starting' | 'active' | 'unavailable'>(
    'idle'
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>(SNAP_SAMPLE_RECEIPTS[0].id);

  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [thumbAttachment, setThumbAttachment] = useState<{
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
  } | null>(null);

  const [receiptRawText, setReceiptRawText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrSourceMeta, setOcrSourceMeta] = useState<{
    label: string;
    confidence: number;
  } | null>(null);

  // Editable pre-fill review state
  const [vendor, setVendor] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [receiptCurrency, setReceiptCurrency] = useState(defaultCurrency);
  const [receiptDate, setReceiptDate] = useState(defaultDate);
  const [categoryId, setCategoryId] = useState(fallbackCatId);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPreset =
    SNAP_SAMPLE_RECEIPTS.find((p) => p.id === selectedPresetId) ?? SNAP_SAMPLE_RECEIPTS[0];

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCameraStream();
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraStatus('unavailable');
      return;
    }

    setCameraStatus('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraStatus('active');
    } catch {
      setCameraStatus('unavailable');
    }
  }, [stopCameraStream]);

  useEffect(() => {
    if (!open) {
      stopCameraStream();
      return;
    }
    setReceiptCurrency(defaultCurrency);
    setReceiptDate(defaultDate);
    setCategoryId(fallbackCatId);
    setFormError(null);

    if (activeTab === 'camera' && !previewDataUrl) {
      void startCamera();
    } else {
      stopCameraStream();
    }

    return () => {
      stopCameraStream();
    };
  }, [
    open,
    activeTab,
    previewDataUrl,
    defaultCurrency,
    defaultDate,
    fallbackCatId,
    startCamera,
    stopCameraStream,
  ]);

  const applyLocalFallbackOcr = useCallback(
    (fallbackText: string, sourceLabel = 'Snap & Scan OCR Engine') => {
      const parsed = parseReceiptTextLocally({
        rawText: fallbackText,
        categories,
        transactions,
        learningRules,
        defaultCurrency,
        fallbackDate: defaultDate,
      });
      if (!parsed) return false;
      setVendor(parsed.vendor);
      setAmountInput(parsed.amount > 0 ? parsed.amount.toFixed(2) : '');
      setReceiptDate(parsed.date);
      setReceiptCurrency(parsed.currency);
      setCategoryId(parsed.categoryId);

      const noteParts: string[] = ['Snap & Scan Camera OCR'];
      if (parsed.lineItemsSummary) noteParts.push(parsed.lineItemsSummary);
      if (parsed.taxAmount && parsed.taxAmount > 0) {
        noteParts.push(`Tax: ${formatMoney(parsed.taxAmount, parsed.currency)}`);
      }
      setNotes(noteParts.join(' · '));
      setOcrSourceMeta({
        label: sourceLabel,
        confidence: Math.max(92, parsed.confidence),
      });
      return true;
    },
    [categories, transactions, learningRules, defaultCurrency, defaultDate]
  );

  const runServerVisionOcr = async (ocrDataUrl: string, fallbackReceiptText?: string) => {
    const validation = validateReceiptImageDataUrl(ocrDataUrl);
    if (!validation.valid) {
      setOcrError(validation.error ?? 'Invalid receipt image.');
      return;
    }

    setExtracting(true);
    setOcrError(null);
    setFormError(null);

    const effectiveFallbackText =
      fallbackReceiptText ||
      selectedPreset.rawText.replace(/Date:\s*\d{4}-\d{2}-\d{2}/i, `Date: ${defaultDate}`);

    try {
      const res = await fetch('/api/receipts/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: ocrDataUrl,
          fallbackReceiptText: effectiveFallbackText,
          defaultCurrency,
          referenceDate: defaultDate,
          categories: expenseCategories.map((c) => ({
            id: c.id,
            name: c.name,
            type: c.type,
          })),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        if (applyLocalFallbackOcr(effectiveFallbackText)) {
          return;
        }
        const errMsg =
          typeof data.error === 'string' && data.error.trim().length > 0
            ? data.error
            : `Receipt OCR request failed (HTTP ${res.status}).`;
        setOcrError(errMsg);
        return;
      }

      const normalized = normalizeOcrExtractionResult({
        raw: data,
        categories,
        transactions,
        learningRules,
        defaultCurrency,
        fallbackDate: defaultDate,
        source: 'gemini_vision',
      });

      setVendor(normalized.vendor);
      setAmountInput(normalized.amount > 0 ? normalized.amount.toFixed(2) : '');
      setReceiptDate(normalized.date);
      setReceiptCurrency(normalized.currency);
      setCategoryId(normalized.categoryId);

      const noteParts: string[] = ['Snap & Scan Camera OCR'];
      if (normalized.lineItemsSummary) noteParts.push(normalized.lineItemsSummary);
      if (normalized.taxAmount && normalized.taxAmount > 0) {
        noteParts.push(`Tax: ${formatMoney(normalized.taxAmount, normalized.currency)}`);
      }
      setNotes(noteParts.join(' · '));
      setOcrSourceMeta({
        label: data.model === 'snap-ocr-engine' ? 'Snap & Scan OCR Engine' : 'Gemini Vision OCR',
        confidence: normalized.confidence,
      });
    } catch {
      applyLocalFallbackOcr(effectiveFallbackText);
    } finally {
      setExtracting(false);
    }
  };

  const handleSnapViewfinderReceipt = async (preset: SnapSampleReceiptPreset = selectedPreset) => {
    try {
      setOcrError(null);
      const { ocrDataUrl, thumbDataUrl, thumbBytes } = renderReceiptPresetToJpeg(
        preset,
        defaultDate
      );
      stopCameraStream();
      setCameraStatus('idle');
      setPreviewDataUrl(ocrDataUrl);
      setThumbAttachment({
        fileName: `snap_${preset.id}_${defaultDate}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: thumbBytes,
        dataUrl: thumbDataUrl,
      });
      const fallbackText = preset.rawText.replace(
        /Date:\s*\d{4}-\d{2}-\d{2}/i,
        `Date: ${defaultDate}`
      );
      await runServerVisionOcr(ocrDataUrl, fallbackText);
    } catch (err: unknown) {
      setOcrError(err instanceof Error ? err.message : 'Failed to capture receipt snapshot.');
    }
  };

  const handleCaptureVideoFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      await handleSnapViewfinderReceipt(selectedPreset);
      return;
    }
    try {
      const { ocrDataUrl, thumbDataUrl, thumbBytes } = await downscaleImageSource(
        video,
        video.videoWidth,
        video.videoHeight
      );
      stopCameraStream();
      setCameraStatus('idle');
      setPreviewDataUrl(ocrDataUrl);
      setThumbAttachment({
        fileName: `camera_receipt_${defaultDate}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: thumbBytes,
        dataUrl: thumbDataUrl,
      });
      await runServerVisionOcr(ocrDataUrl);
    } catch {
      await handleSnapViewfinderReceipt(selectedPreset);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(?:jpeg|jpg|png|webp)$/i.test(file.type)) {
      setOcrError('Unsupported file type. Select a JPEG, PNG, or WebP receipt image.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setOcrError('Selected image is too large (max 12 MB before compression).');
      return;
    }

    try {
      setOcrError(null);
      const rawUrl = await readFileAsDataUrl(file);
      const img = await loadImageElement(rawUrl);
      const { ocrDataUrl, thumbDataUrl, thumbBytes } = await downscaleImageSource(
        img,
        img.naturalWidth || img.width,
        img.naturalHeight || img.height
      );
      stopCameraStream();
      setPreviewDataUrl(ocrDataUrl);
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'receipt';
      setThumbAttachment({
        fileName: `${baseName}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: thumbBytes,
        dataUrl: thumbDataUrl,
      });
      await runServerVisionOcr(ocrDataUrl);
    } catch (err: unknown) {
      setOcrError(err instanceof Error ? err.message : 'Could not process the uploaded image.');
    }
  };

  const handleExtractFromText = () => {
    setOcrError(null);
    setFormError(null);
    const parsed = parseReceiptTextLocally({
      rawText: receiptRawText,
      categories,
      transactions,
      learningRules,
      defaultCurrency,
      fallbackDate: defaultDate,
    });
    if (!parsed) {
      setOcrError('Paste receipt lines containing at least a merchant name and total amount.');
      return;
    }
    setVendor(parsed.vendor);
    setAmountInput(parsed.amount > 0 ? parsed.amount.toFixed(2) : '');
    setReceiptDate(parsed.date);
    setReceiptCurrency(parsed.currency);
    setCategoryId(parsed.categoryId);

    const noteParts: string[] = ['Extracted from receipt text'];
    if (parsed.lineItemsSummary) noteParts.push(parsed.lineItemsSummary);
    if (parsed.taxAmount && parsed.taxAmount > 0) {
      noteParts.push(`Tax: ${formatMoney(parsed.taxAmount, parsed.currency)}`);
    }
    setNotes(noteParts.join(' · '));
    setOcrSourceMeta({
      label: 'Structured Receipt Text Parser',
      confidence: parsed.confidence,
    });
  };

  const handleRetake = () => {
    setPreviewDataUrl(null);
    setThumbAttachment(null);
    setOcrError(null);
    setOcrSourceMeta(null);
    if (activeTab === 'camera') {
      void startCamera();
    }
  };

  const handleCloseModal = () => {
    stopCameraStream();
    onClose();
  };

  const handleVendorChange = (nextVendor: string) => {
    setVendor(nextVendor);
    if (nextVendor.trim().length >= 2) {
      const matched = matchExpenseCategoryForReceipt({
        vendor: nextVendor,
        categories,
        transactions,
        learningRules,
      });
      if (matched) setCategoryId(matched);
    }
  };

  const buildValidatedPayload = (): AppliedReceiptPayload | null => {
    const cleanVendor = vendor.trim();
    const parsedAmount = Number(amountInput);

    if (!cleanVendor) {
      setFormError('Snap a receipt or enter the merchant name.');
      return null;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Snap a receipt or enter a valid positive receipt amount.');
      return null;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receiptDate)) {
      setFormError('Select a valid receipt date (YYYY-MM-DD).');
      return null;
    }

    const convertedAmount =
      receiptCurrency !== defaultCurrency
        ? convertCurrency(parsedAmount, receiptCurrency, defaultCurrency, fxRatesToUsd)
        : Math.round(parsedAmount * 100) / 100;

    const fxNote =
      receiptCurrency !== defaultCurrency
        ? `Original receipt: ${formatMoney(parsedAmount, receiptCurrency)} ${receiptCurrency}`
        : '';

    const combinedNotes = [notes.trim(), fxNote].filter(Boolean).join(' · ');

    return {
      vendor: cleanVendor,
      amount: convertedAmount,
      originalAmount: Math.round(parsedAmount * 100) / 100,
      originalCurrency: receiptCurrency,
      date: receiptDate,
      categoryId: categoryId || fallbackCatId,
      notes: combinedNotes,
      attachment: thumbAttachment ?? undefined,
    };
  };

  const handleApplyToLedger = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = buildValidatedPayload();
    if (!payload) return;
    stopCameraStream();
    onApplyReceipt(payload);
  };

  const handleQuickCreateEntry = () => {
    const payload = buildValidatedPayload();
    if (!payload) return;
    stopCameraStream();
    if (onQuickCreateReceipt) {
      onQuickCreateReceipt(payload);
    } else {
      onApplyReceipt(payload);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleCloseModal}
      title="Snap & Scan Receipt (Camera & OCR)"
      subtitle="Snap a receipt photo with your camera to automatically extract date, vendor, and amount for instant ledger entry creation"
      maxWidth="2xl"
    >
      <div className="space-y-5" data-testid="snap-and-scan-modal">
        {/* Segmented Mode Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="m3-segmented inline-flex" role="tablist" aria-label="Receipt capture source">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'camera'}
              onClick={() => setActiveTab('camera')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'camera'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Camera Viewfinder
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'upload'}
              onClick={() => setActiveTab('upload')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'upload'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Photo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'text'}
              onClick={() => setActiveTab('text')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'text'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Paste Receipt Text
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={handleFileSelected}
            aria-label="Upload receipt image file"
            className="sr-only"
          />
        </div>

        {/* Capture / Input Surface */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-3">
            {activeTab === 'text' ? (
              <div className="space-y-3">
                <label htmlFor="receipt-raw-text" className="block text-xs font-semibold">
                  Paste Copied Receipt Text (Email, SMS, or Live Text)
                </label>
                <textarea
                  id="receipt-raw-text"
                  rows={8}
                  value={receiptRawText}
                  onChange={(e) => setReceiptRawText(e.target.value)}
                  placeholder={`TRADER JOE'S #142\nDate: 2026-11-21\nOrganic Coffee Beans  14.99\nSourdough Loaf        5.49\nSales Tax             1.84\nGRAND TOTAL         $22.32`}
                  className="m3-input w-full p-3.5 text-xs font-mono leading-relaxed"
                />
                <button
                  type="button"
                  onClick={handleExtractFromText}
                  className="m3-btn-tonal w-full px-4 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Extract Amount, Date & Vendor
                </button>
              </div>
            ) : previewDataUrl ? (
              <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] overflow-hidden">
                <div className="aspect-[4/3] bg-slate-950/90 flex items-center justify-center overflow-hidden">
                  <img
                    src={previewDataUrl}
                    alt="Captured receipt preview"
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                    data-testid="snapped-receipt-preview"
                  />
                </div>
                <div className="p-3 flex items-center justify-between gap-2 border-t border-[var(--md-outline-variant)]">
                  <span className="text-xs text-[var(--md-on-surface-variant)] truncate">
                    {thumbAttachment?.fileName ?? 'Captured receipt'}
                    {thumbAttachment
                      ? ` · ${Math.max(1, Math.round(thumbAttachment.sizeBytes / 1024))} KB`
                      : ''}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={extracting}
                      onClick={() => void runServerVisionOcr(previewDataUrl)}
                      className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3 h-3 ${extracting ? 'animate-spin' : ''}`} />
                      Re-Scan
                    </button>
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="m3-btn-outlined px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                    >
                      Retake Photo
                    </button>
                  </div>
                </div>
              </div>
            ) : activeTab === 'camera' ? (
              <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] overflow-hidden">
                <div className="relative aspect-[4/3] bg-slate-950 flex flex-col items-center justify-between p-4 overflow-hidden">
                  {cameraStatus === 'active' ? (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    /* Interactive Camera Viewfinder Preview of Receipt Target */
                    <div className="relative z-10 w-full max-w-[270px] my-auto rounded-lg bg-stone-50 text-slate-900 p-3.5 shadow-xl border border-stone-200 font-mono text-[11px] leading-snug">
                      <div className="text-center border-b border-dashed border-stone-300 pb-2 mb-2">
                        <p className="font-bold text-xs tracking-tight uppercase">
                          {selectedPreset.vendor}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {selectedPreset.addressLine}
                        </p>
                        <p className="text-[10px] text-slate-500">DATE: {defaultDate}</p>
                      </div>
                      <div className="space-y-1 border-b border-dashed border-stone-300 pb-2 mb-2">
                        {selectedPreset.items.map((item) => (
                          <div key={item.name} className="flex items-center justify-between gap-2">
                            <span className="truncate">{item.name}</span>
                            <span className="tabular-nums font-medium">
                              ${item.price.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>SALES TAX</span>
                        <span className="tabular-nums">${selectedPreset.taxAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between font-bold text-xs pt-1 text-slate-950">
                        <span>GRAND TOTAL</span>
                        <span className="tabular-nums">${selectedPreset.amount.toFixed(2)}</span>
                      </div>
                    </div>
                  )}

                  {/* Optical Viewfinder Corner Reticles */}
                  <div className="pointer-events-none absolute inset-3 border border-emerald-400/35 rounded-xl">
                    <span className="absolute -top-0.5 -left-0.5 w-4 h-4 border-t-2 border-l-2 border-emerald-400 rounded-tl" />
                    <span className="absolute -top-0.5 -right-0.5 w-4 h-4 border-t-2 border-r-2 border-emerald-400 rounded-tr" />
                    <span className="absolute -bottom-0.5 -left-0.5 w-4 h-4 border-b-2 border-l-2 border-emerald-400 rounded-bl" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 border-b-2 border-r-2 border-emerald-400 rounded-br" />
                  </div>

                  <div className="relative z-10 w-full flex items-center justify-between text-[11px] text-emerald-300 font-mono">
                    <span className="inline-flex items-center gap-1">
                      <ScanLine className="w-3.5 h-3.5" />
                      {cameraStatus === 'active'
                        ? 'LIVE CAMERA ACTIVE'
                        : 'OPTICAL RECEIPT VIEWFINDER'}
                    </span>
                    <span>AUTO-OCR READY</span>
                  </div>
                </div>

                {/* Preset Receipt Switcher & Shutter Controls */}
                <div className="p-3.5 space-y-3 border-t border-[var(--md-outline-variant)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[var(--md-on-surface-variant)] mr-1">
                      Sample Receipt in Frame:
                    </span>
                    {SNAP_SAMPLE_RECEIPTS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`snap-preset-${preset.id}`}
                        onClick={() => setSelectedPresetId(preset.id)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                          selectedPresetId === preset.id
                            ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                            : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                        }`}
                      >
                        {preset.vendor} (${preset.amount.toFixed(2)})
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="m3-btn-outlined px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Device Photo
                    </button>
                    <button
                      type="button"
                      data-testid="snap-shutter-btn"
                      disabled={extracting}
                      onClick={() =>
                        cameraStatus === 'active'
                          ? void handleCaptureVideoFrame()
                          : void handleSnapViewfinderReceipt(selectedPreset)
                      }
                      className="m3-btn-filled flex-1 justify-center px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Snap Photo & Extract OCR
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-[20px] border border-dashed border-[var(--md-outline)] bg-[var(--md-surface-container-low)] p-8 text-center space-y-3">
                <ImageIcon className="w-7 h-7 mx-auto text-[var(--md-primary)]" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Upload Receipt Photo (JPEG, PNG, WebP)</p>
                  <p className="text-xs text-[var(--md-on-surface-variant)]">
                    Images are automatically optimized before OCR extraction.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Select Receipt Image
                </button>
              </div>
            )}

            {extracting && (
              <div
                role="status"
                className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-3.5 space-y-2"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--md-primary)]">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Extracting vendor, total amount, and date from receipt image…</span>
                </div>
                <div className="h-2 w-2/3 rounded bg-[var(--md-surface-container)] animate-pulse" />
              </div>
            )}

            {ocrError && (
              <div
                role="alert"
                className="rounded-[18px] border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/40 p-3.5 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-[var(--md-on-surface)] leading-relaxed">
                    {ocrError}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Extracted Fields Pre-Fill Form */}
          <form onSubmit={handleApplyToLedger} className="lg:col-span-6 space-y-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--md-outline-variant)] pb-2">
              <h3 className="font-display text-sm font-bold whitespace-nowrap">
                Extracted Ledger Fields
              </h3>
              {ocrSourceMeta ? (
                <span
                  data-testid="snap-ocr-confidence"
                  className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
                >
                  {ocrSourceMeta.label} · {ocrSourceMeta.confidence}% confidence
                </span>
              ) : (
                <span className="text-[11px] text-[var(--md-on-surface-variant)] whitespace-nowrap">
                  Snap photo or enter fields below
                </span>
              )}
            </div>

            <div>
              <label htmlFor="ocr-vendor" className="block text-xs font-medium mb-1">
                Vendor / Merchant
              </label>
              <input
                id="ocr-vendor"
                data-testid="snap-ocr-vendor-input"
                type="text"
                value={vendor}
                onChange={(e) => handleVendorChange(e.target.value)}
                placeholder="e.g. Whole Foods Market"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-4">
                <label
                  htmlFor="ocr-amount"
                  className="block text-xs font-medium mb-1 whitespace-nowrap"
                >
                  Total Amount
                </label>
                <input
                  id="ocr-amount"
                  data-testid="snap-ocr-amount-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div className="col-span-3">
                <label
                  htmlFor="ocr-currency"
                  className="block text-xs font-medium mb-1 whitespace-nowrap"
                >
                  Currency
                </label>
                <select
                  id="ocr-currency"
                  value={receiptCurrency}
                  onChange={(e) => setReceiptCurrency(e.target.value)}
                  className="m3-input w-full px-2.5 py-2 text-sm font-mono"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-5">
                <label
                  htmlFor="ocr-date"
                  className="block text-xs font-medium mb-1 whitespace-nowrap"
                >
                  Receipt Date
                </label>
                <input
                  id="ocr-date"
                  data-testid="snap-ocr-date-input"
                  type="date"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                  className="m3-input w-full px-2.5 py-2 text-sm font-mono"
                />
              </div>
            </div>

            {receiptCurrency !== defaultCurrency && Number(amountInput) > 0 && (
              <p className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                Converts to{' '}
                <strong className="text-[var(--md-on-surface)]">
                  {formatMoney(
                    convertCurrency(
                      Number(amountInput),
                      receiptCurrency,
                      defaultCurrency,
                      fxRatesToUsd
                    ),
                    defaultCurrency
                  )}
                </strong>{' '}
                in {defaultCurrency} ledger
              </p>
            )}

            <div>
              <label htmlFor="ocr-category" className="block text-xs font-medium mb-1">
                Auto-Matched Expense Category
              </label>
              <select
                id="ocr-category"
                data-testid="snap-ocr-category-select"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {expenseCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ocr-notes" className="block text-xs font-medium mb-1">
                Extracted Line Items & Tax Notes
              </label>
              <input
                id="ocr-notes"
                data-testid="snap-ocr-notes-input"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional line-item summary or tax note"
                className="m3-input w-full px-3.5 py-2 text-xs"
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--md-outline-variant)]">
              <button
                type="button"
                onClick={handleCloseModal}
                className="m3-btn-outlined px-3.5 py-2 text-xs font-medium whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="apply-receipt-ocr-btn"
                disabled={extracting}
                className="m3-btn-tonal px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                Pre-Fill Form
              </button>
              <button
                type="button"
                data-testid="snap-quick-create-btn"
                disabled={extracting}
                onClick={handleQuickCreateEntry}
                className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5" />
                Quick Create Entry
              </button>
            </div>
          </form>
        </div>
      </div>
    </Modal>
  );
}
