declare global {
  interface Window {
    __TAURI_INTERNALS__?: {
      invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
  }
}

async function checkOfflineDesktopEngine(): Promise<void> {
  try {
    const invoke = window.__TAURI_INTERNALS__?.invoke;
    if (typeof invoke === 'function') {
      await invoke('app_runtime_info');
    }
  } catch {
    // Pure browser or offline fallback requires zero network calls.
  }
}

export function initSplashDismissal(): void {
  const splash = document.getElementById('pc-splash');
  const statusEl = document.getElementById('pc-splash-status');
  if (!splash) {
    return;
  }

  void checkOfflineDesktopEngine().finally(() => {
    if (statusEl) {
      statusEl.textContent = 'Ready';
    }
    window.setTimeout(() => {
      splash.classList.add('pc-splash-hidden');
      window.setTimeout(() => splash.remove(), 300);
    }, 150);
  });
}
