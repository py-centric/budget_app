# Afrihost Static Deployment Guide - PyCentric Treasury (budget_app)

Zero-backend, zero-CDN offline SPA bundle for Afrihost shared hosting ($0 GCP cost).

## Suggested Subdomain and Upload Path

- **Suggested subdomain:** `budget.pycentric.co.za` (alternative: `treasury.pycentric.co.za`)
- **cPanel document root:** `public_html/budget.pycentric.co.za/` (or the configured subdomain root in cPanel Domains)
- **Local bundle directory:** `web/dist-afrihost/` (gitignored; generated on build)

## Build Steps

```bash
cd web
bun test
bun run typecheck
bun run build
```

`web/vite.config.ts` emits `web/dist-afrihost/` and writes `web/dist-afrihost/.htaccess` automatically. `deploy/afrihost/.htaccess` mirrors that configuration in version control.

## Upload Steps (cPanel File Manager or SFTP/FTP)

1. Point `budget.pycentric.co.za` to its document root in cPanel and issue the Let's Encrypt AutoSSL certificate.
2. Enable "Show Hidden Files (dotfiles)" in cPanel File Manager or your FTP/SFTP client so `.htaccess` is not skipped.
3. Upload the **contents** of `web/dist-afrihost/` (including `.htaccess`, `index.html`, and `assets/`) into `public_html/budget.pycentric.co.za/`.
4. No PHP version requirement, database, cron job, or environment variables are needed.

If Apache returns HTTP 500 after upload due to restricted `AllowOverride`, comment out `Options -MultiViews` and the `Options -Indexes` block first, then retest.

## `.htaccess` Controls

- SPA fallback to `index.html` (serves real files and directories untouched)
- `mod_deflate` compression for HTML, CSS, JS, JSON, and SVG
- `Cache-Control: public, max-age=31536000, immutable` on hashed JS/CSS/font/image assets
- `Cache-Control: no-cache, must-revalidate` on `index.html`
- Security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and strict offline CSP (`connect-src 'none'`, `frame-ancestors 'self'`)

## Post-Deploy Smoke Checks

```bash
curl -sI https://budget.pycentric.co.za/ | grep -iE 'HTTP/|content-security-policy|x-content-type-options|x-frame-options|referrer-policy|cache-control'
curl -sI -H "Accept-Encoding: gzip" https://budget.pycentric.co.za/ | grep -i 'content-encoding'
curl -sI https://budget.pycentric.co.za/deep/link | head -n 1   # expect HTTP/2 200 (SPA fallback)
```

In a browser, open DevTools Network tab, reload, and confirm zero external requests and that local BigInt ZAR ledger actions work offline.

## Free-to-Paid Funnel Check

Confirm the deployed page footer/branding displays the "Built by PyCentric" attribution link pointing to `https://pycentric.co.za` (and any managed treasury / advisory upgrade CTA) so free static users have a clear conversion path to PyCentric paid offerings.
