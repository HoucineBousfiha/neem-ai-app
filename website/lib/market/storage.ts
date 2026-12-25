// What the marketplace keeps in this browser: the cart, the guest id, guests' order links, the
// delivery details typed last time. Private windows may refuse it: everything then lasts for the page.
const PREFIX = "neem.market.";
const fallback = new Map<string, string>();

export function readStored<T>(key: string): T | null {
  let text: string | null | undefined;
  try {
    text = localStorage.getItem(PREFIX + key);
  } catch {
    text = fallback.get(key);
  }
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: unknown) {
  const text = JSON.stringify(value);
  fallback.set(key, text);
  try {
    localStorage.setItem(PREFIX + key, text);
  } catch {
    // Kept in memory for this page.
  }
}

/** Another tab changed it. */
export function onStored(key: string, listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === PREFIX + key) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

export type Contact = { name: string; phone: string; address: string };
export type GuestOrder = { number: string; token: string; placedAt: string };
