import asyncio
import os
import shutil
from pathlib import Path
from playwright.async_api import async_playwright

OUT_DIR = Path("/home/v/Projects/L3_ventures/budget_app/docs/ga-evidence")
SHOT_DIR = OUT_DIR / "screenshots"
VIDEO_TMP = OUT_DIR / "video_tmp"
RAW_VIDEO = OUT_DIR / "walkthrough_raw.webm"
URL = "http://127.0.0.1:5234/"

SHOW_CLICKS_JS = """
(() => {
  if (window.__pcShowClicksInstalled) return;
  window.__pcShowClicksInstalled = true;
  document.addEventListener('click', (e) => {
    const ring = document.createElement('div');
    ring.style.position = 'fixed';
    ring.style.left = (e.clientX - 18) + 'px';
    ring.style.top = (e.clientY - 18) + 'px';
    ring.style.width = '36px';
    ring.style.height = '36px';
    ring.style.borderRadius = '50%';
    ring.style.border = '3px solid #A78BFA';
    ring.style.background = 'rgba(124, 58, 237, 0.25)';
    ring.style.pointerEvents = 'none';
    ring.style.zIndex = '999999';
    ring.style.transform = 'scale(0.6)';
    ring.style.transition = 'transform 320ms ease-out, opacity 320ms ease-out';
    document.body.appendChild(ring);
    requestAnimationFrame(() => {
      ring.style.transform = 'scale(1.6)';
      ring.style.opacity = '0';
    });
    setTimeout(() => ring.remove(), 360);
  }, true);
})();
"""


async def main() -> None:
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    if VIDEO_TMP.exists():
        shutil.rmtree(VIDEO_TMP)
    VIDEO_TMP.mkdir(parents=True, exist_ok=True)

    console_errors: list[str] = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1920, "height": 1080},
            record_video_dir=str(VIDEO_TMP),
            record_video_size={"width": 1920, "height": 1080},
        )
        page = await context.new_page()
        page.on(
            "console",
            lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
        )
        page.on("pageerror", lambda err: console_errors.append(str(err)))

        await page.add_init_script(SHOW_CLICKS_JS)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_selector("#page-heading")
        await page.wait_for_timeout(1400)
        await page.screenshot(path=str(SHOT_DIR / "01_dashboard_obsidian.png"), full_page=False)

        # Toggle Daylight Ivory theme
        await page.click("button[data-theme-choice='light']")
        await page.wait_for_timeout(1200)
        await page.screenshot(path=str(SHOT_DIR / "02_dashboard_ivory.png"), full_page=False)

        # Return to Obsidian Dark & navigate to Transactions Ledger
        await page.click("button[data-theme-choice='dark']")
        await page.wait_for_timeout(700)
        await page.click("button[data-nav-target='ledger']")
        await page.wait_for_selector("#ledger-search")
        await page.wait_for_timeout(1200)
        await page.screenshot(path=str(SHOT_DIR / "03_ledger.png"), full_page=False)

        # Open New Entry modal and create a live ZAR transaction
        await page.click("button[data-add-tx]")
        await page.wait_for_selector("#tx-description")
        await page.fill("#tx-description", "Executive Advisory Retainer - Sandton")
        await page.fill("#tx-amount", "14500.00")
        await page.wait_for_timeout(900)
        await page.screenshot(path=str(SHOT_DIR / "04_new_entry_modal.png"), full_page=False)
        await page.click("#tx-form button[type='submit']")
        await page.wait_for_timeout(1100)

        # Recurring Bills & Subscriptions Calendar
        await page.click("button[data-nav-target='calendar']")
        await page.wait_for_timeout(1300)
        await page.screenshot(path=str(SHOT_DIR / "05_bills_calendar.png"), full_page=False)

        # Analytics & 6-Month Forecast
        await page.click("button[data-nav-target='forecast']")
        await page.wait_for_timeout(1300)
        await page.screenshot(path=str(SHOT_DIR / "06_forecast.png"), full_page=False)

        # Stokvel Circle
        await page.click("button[data-nav-target='stokvel']")
        await page.wait_for_timeout(1200)
        await page.screenshot(path=str(SHOT_DIR / "07_stokvel.png"), full_page=False)

        # Settings (Workspaces, PIN Lock, Portability, Shortcuts)
        await page.click("button[data-nav-target='settings']")
        await page.wait_for_timeout(1200)
        await page.screenshot(path=str(SHOT_DIR / "08_settings.png"), full_page=False)

        # Switch to Business Workspace and return to Dashboard
        await page.click("button[data-switch-workspace='ws-business']")
        await page.wait_for_timeout(800)
        await page.click("button[data-nav-target='dashboard']")
        await page.wait_for_timeout(1300)
        await page.screenshot(path=str(SHOT_DIR / "09_business_dashboard.png"), full_page=False)

        video_path = await page.video.path() if page.video else None
        await context.close()
        await browser.close()

    if video_path and Path(video_path).exists():
        shutil.move(video_path, RAW_VIDEO)
    shutil.rmtree(VIDEO_TMP, ignore_errors=True)

    print(f"CAPTURED_VIDEO={RAW_VIDEO} ({RAW_VIDEO.stat().st_size if RAW_VIDEO.exists() else 0} bytes)")
    print(f"SCREENSHOTS={len(list(SHOT_DIR.glob('*.png')))}")
    print(f"CONSOLE_ERRORS={len(console_errors)}")
    if console_errors:
        for err in console_errors:
            print("ERR:", err)
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
