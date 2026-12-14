// WCAG 2.2 contrast audit for all four treasury themes.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

function parseBlock(selector) {
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([\\s\\S]*?)\\n\\}', 'm');
  const m = css.match(re);
  if (!m) throw new Error('block not found: ' + selector);
  const vars = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^\s*(--[\w-]+):\s*(.+?);\s*$/);
    if (kv) vars[kv[1]] = kv[2].trim();
  }
  return vars;
}

function parseColor(str) {
  str = str.trim();
  let m = str.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  m = str.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const parts = m[1].split(',').map((s) => parseFloat(s.trim()));
    return [parts[0], parts[1], parts[2], parts[3] ?? 1];
  }
  throw new Error('cannot parse color: ' + str);
}

function composite(fg, bg) {
  const a = fg[3];
  return [
    Math.round(fg[0] * a + bg[0] * (1 - a)),
    Math.round(fg[1] * a + bg[1] * (1 - a)),
    Math.round(fg[2] * a + bg[2] * (1 - a)),
    1,
  ];
}

function lum(c) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}

function ratio(a, b) {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const themes = {
  dark: parseBlock(':root,\nhtml[data-theme="dark"]'),
  light: parseBlock('html[data-theme="light"]'),
  warmpaper: parseBlock('html[data-theme="warmpaper"]'),
  highcontrast: parseBlock('html[data-theme="highcontrast"]'),
};

let failures = 0;
for (const [name, v] of Object.entries(themes)) {
  const col = (k) => parseColor(v[k]);
  const bg = col('--bg');
  const surface = col('--surface');
  const surface2 = col('--surface-2');
  const sidebar = col('--sidebar-bg');
  const brand = col('--brand');
  const brandSoft = composite(col('--brand-soft'), surface);
  const brandSoftSidebar = composite(col('--brand-soft'), sidebar);
  const onBrand = name === 'highcontrast' ? [0, 0, 0, 1] : [255, 255, 255, 1];
  const checks = [
    ['text/bg', col('--text'), bg, 7],
    ['text/surface', col('--text'), surface, 7],
    ['text-secondary/surface', col('--text-secondary'), surface, 4.5],
    ['muted/bg', col('--muted'), bg, 4.5],
    ['muted/surface', col('--muted'), surface, 4.5],
    ['muted/surface-2 (th)', col('--muted'), surface2, 4.5],
    ['brand-text/brand-soft (badge)', col('--brand-text'), brandSoft, 4.5],
    ['brand-text/brand-soft (nav on sidebar)', col('--brand-text'), brandSoftSidebar, 4.5],
    ['on-brand/brand (primary btn)', onBrand, brand, 4.5],
    ['positive/positive-soft', col('--positive'), composite(col('--positive-soft'), surface), 4.5],
    ['warning/warning-soft', col('--warning'), composite(col('--warning-soft'), surface), 4.5],
    ['danger/danger-soft', col('--danger'), composite(col('--danger-soft'), surface), 4.5],
    ['info/info-soft', col('--info'), composite(col('--info-soft'), surface), 4.5],
    ['danger/surface (form-error)', col('--danger'), surface, 4.5],
    ['positive/surface (offline badge text)', col('--positive'), composite(col('--positive-soft'), sidebar), 4.5],
    ['line-strong/surface (input border)', col('--line-strong'), surface, 3],
    ['brand-ring/surface (focus ring)', col('--brand-ring'), surface, 3],
  ];
  console.log(`\n== ${name} ==`);
  for (const [label, fg, bgc, min] of checks) {
    const r = ratio(fg, bgc);
    const ok = r >= min;
    if (!ok) failures += 1;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${r.toFixed(2)}:1 (min ${min}) ${label}`);
  }
}
console.log(failures === 0 ? '\nALL CONTRAST CHECKS PASS' : `\n${failures} CONTRAST FAILURES`);
process.exit(failures === 0 ? 0 : 1);