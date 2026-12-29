// The server keeps what it read of the catalog for a while. When the live server says a page
// changed, the browser asks for one read from this moment on; the cookie holds the time, nothing else.
export const FRESH_COOKIE = "neem_fresh";
export const FRESH_SECONDS = 60;

/** `once`: for the page being read again now, not the ones opened after it. */
export function askFresh({ once = false } = {}) {
  // A change told to this browser still counts for the rest of its minute.
  const seconds = once && !document.cookie.includes(`${FRESH_COOKIE}=`) ? 3 : FRESH_SECONDS;
  document.cookie = `${FRESH_COOKIE}=${Date.now()}; path=/; max-age=${seconds}; samesite=lax`;
}
