/** Where to go back to after signing in: a page of this site only, whatever the address says. */
export function returnPath(next: string | null) {
  if (!next?.startsWith("/")) return null;
  const site = "https://neem.invalid";
  try {
    const url = new URL(next, site);
    const path = url.pathname + url.search;
    // "//other.site" would leave this one, also when dots in the path lead to it.
    return url.origin === site && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}

/** The sign-in page's address, coming back to `path` (as the page's language writes it). */
export const signInPath = (path: string) => `/sign-in?next=${encodeURIComponent(path)}`;
