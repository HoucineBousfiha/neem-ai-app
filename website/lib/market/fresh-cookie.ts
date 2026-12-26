// The server keeps what it read of the catalog for a minute. When the live server says a page
// changed, the browser asks for one read from this moment on; the cookie holds the time, nothing else.
export const FRESH_COOKIE = "neem_fresh";
export const FRESH_SECONDS = 60;

export function askFresh() {
  document.cookie = `${FRESH_COOKIE}=${Date.now()}; path=/; max-age=${FRESH_SECONDS}; samesite=lax`;
}
