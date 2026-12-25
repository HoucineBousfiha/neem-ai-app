// Calls from the marketplace pages to the Expo API: what must be read or written fresh (cart prices,
// checkout, orders, suggestions). Guests are known by an id kept in this browser, like the app's.
import { AdminApiError, adminFetch, type GetToken } from "@/lib/admin-api";

import { readStored, writeStored } from "./storage";

export type { GetToken };
export { AdminApiError as ApiError };

function guestId() {
  const known = readStored<string>("guest");
  if (known) return known;
  const id = crypto.randomUUID();
  writeStored("guest", id);
  return id;
}

export const marketFetch = <T>(path: string, getToken: GetToken, init: { method?: string; json?: unknown } = {}) =>
  adminFetch<T>(path, getToken, {
    method: init.method,
    headers: { "X-Neem-Guest": guestId(), ...(init.json !== undefined && { "Content-Type": "application/json" }) },
    body: init.json === undefined ? undefined : JSON.stringify(init.json),
  });

/** Nobody signed in, or it doesn't matter who asks. */
export const asGuest: GetToken = async () => null;

/** Tries twice, 1.5 s apart: a lost answer may pass the second time, a refusal won't. */
export async function twice<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof AdminApiError && err.status < 500) throw err;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return run();
  }
}
