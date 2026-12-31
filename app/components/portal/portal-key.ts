/**
 * The member's personal portal key lives in sessionStorage only (cleared when
 * the tab closes) and is read through useSyncExternalStore. Supports both
 * participant keys (`kmp_…`) and OC Master Key tokens (`ocm_…`) minted from
 * `/admin`.
 */

const STORE = "kosmodrome:portal-key";
const listeners = new Set<() => void>();

export function subscribeKey(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readKey(): string | null {
  try {
    return window.sessionStorage.getItem(STORE);
  } catch {
    return null;
  }
}

export function writeKey(key: string | null) {
  try {
    if (key) window.sessionStorage.setItem(STORE, key);
    else window.sessionStorage.removeItem(STORE);
  } catch {
    /* storage blocked: the key stays in memory for this render only */
  }
  listeners.forEach((listener) => listener());
}

export const KEY_PATTERN = /^(kmp_[\w-]{20,80}|ocm_[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

/** Pull `#key=kmp_…` or `#key=ocm_…` out of the address bar, store it, and clean the URL. */
export function captureKeyFromHash() {
  const match = /[#&]key=([^&]+)/.exec(window.location.hash);
  if (!match) return;
  const decoded = decodeURIComponent(match[1]);
  if (!KEY_PATTERN.test(decoded)) return;
  writeKey(decoded);
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}
