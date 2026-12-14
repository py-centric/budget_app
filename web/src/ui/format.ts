import { formatZarCents } from '../domain/money.ts';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatZar(cents: bigint, signed: boolean = false): string {
  return formatZarCents(cents, { showCents: true, signed });
}

export function formatPctBps(bps: number): string {
  const whole = Math.round(bps) / 100;
  return `${whole.toFixed(1)}%`;
}

export function clampPct(bps: number): number {
  return Math.max(0, Math.min(100, Math.round(bps / 100)));
}

export interface CashflowBarPoint {
  readonly label: string;
  readonly incomeCents: bigint;
  readonly expenseCents: bigint;
  readonly netCents: bigint;
}

export function renderCashflowSvgChart(points: readonly CashflowBarPoint[]): string {
  if (points.length === 0) {
    return '<div class="empty-state"><h3>No cashflow data</h3><p>Add transactions to populate the treasury cashflow chart.</p></div>';
  }
  const width = 640;
  const height = 220;
  const padLeft = 64;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let maxVal = 100_000n;
  for (const p of points) {
    if (p.incomeCents > maxVal) maxVal = p.incomeCents;
    if (p.expenseCents > maxVal) maxVal = p.expenseCents;
  }

  const maxNum = Number(maxVal);
  const groupW = plotW / points.length;
  const barW = Math.max(12, Math.min(28, groupW * 0.28));

  // Gridline money labels stay in pure BigInt cents; only pixel geometry uses Number.
  const gridLines = [0n, 1n, 2n, 3n, 4n].map((quarter) => {
    const ratio = Number(quarter) / 4;
    const y = padTop + plotH * (1 - ratio);
    const valCents = (maxVal * quarter) / 4n;
    const label = formatZarCents(valCents, { showCents: false });
    return `
      <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="var(--line)" stroke-dasharray="3 3" />
      <text x="${padLeft - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--muted)" class="num">${escapeHtml(label)}</text>
    `;
  });

  const bars = points.map((p, idx) => {
    const cx = padLeft + idx * groupW + groupW / 2;
    const incH = (Number(p.incomeCents) / maxNum) * plotH;
    const expH = (Number(p.expenseCents) / maxNum) * plotH;
    const incY = padTop + plotH - incH;
    const expY = padTop + plotH - expH;
    return `
      <g>
        <rect x="${(cx - barW - 2).toFixed(1)}" y="${incY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, incH).toFixed(1)}" rx="4" fill="var(--brand)">
          <title>${escapeHtml(p.label)} Income: ${escapeHtml(formatZar(p.incomeCents))}</title>
        </rect>
        <rect x="${(cx + 2).toFixed(1)}" y="${expY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, expH).toFixed(1)}" rx="4" fill="var(--warning)">
          <title>${escapeHtml(p.label)} Expense: ${escapeHtml(formatZar(p.expenseCents))}</title>
        </rect>
        <text x="${cx.toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="11" fill="var(--muted)">${escapeHtml(p.label)}</text>
      </g>
    `;
  });

  return `
    <div class="chart-box">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Monthly cashflow comparison chart">
        ${gridLines.join('')}
        ${bars.join('')}
      </svg>
      <div style="display:flex;gap:16px;font-size:0.78rem;color:var(--muted);margin-top:6px;">
        <span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--brand);margin-right:5px;"></span>Inflows</span>
        <span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--warning);margin-right:5px;"></span>Outflows</span>
      </div>
    </div>
  `;
}
