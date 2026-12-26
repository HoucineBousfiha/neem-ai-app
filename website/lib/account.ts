import { adminFetch, type GetToken } from "./admin-api";

// An account made on the website is new to Neem's own database, which carts, orders, shops and teams
// point to: Neem must be told of it before they can be saved, as the app does after sign-in.

const told = new Map<string, Promise<unknown>>();
const KEY = "neem.account";

/** Whose token it is (the API checks it; this only avoids asking twice). */
function subject(token: string) {
  try {
    return (JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}

/** Makes the signed-in account known to Neem, once per tab; nothing to do for a guest. Fails when Neem can't be reached. */
export async function ensureAccount(getToken: GetToken) {
  const token = await getToken();
  const userId = token && subject(token);
  if (!userId) return;
  try {
    if (sessionStorage.getItem(KEY) === userId) return;
  } catch {
    // Asked once per page then.
  }
  const asked =
    told.get(userId) ??
    adminFetch("me", getToken, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locale: document.documentElement.lang }) }).then(() => {
      try {
        sessionStorage.setItem(KEY, userId);
      } catch {}
    });
  told.set(userId, asked);
  try {
    await asked;
  } catch (err) {
    told.delete(userId);
    throw err;
  }
}
