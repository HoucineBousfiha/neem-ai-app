// Calls from the admin area to the Expo API (EAS Hosting), the single backend for writes (PLAN.md
// 7.3). The Clerk session token goes with each call; the API checks the admins table every time.

export const API_URL = process.env.NEXT_PUBLIC_NEEM_API_URL ?? "https://neemai.expo.app";

export type GetToken = () => Promise<string | null>;

/** A non-2xx answer, with the route's `{ error }` code when it sent one. */
export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
  ) {
    super(`Admin API answered ${status}${code ? ` (${code})` : ""}`);
  }
}

export async function adminFetch<T>(path: string, getToken: GetToken, init: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const response = await fetch(`${API_URL}/api/${path}`, {
    ...init,
    headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    cache: "no-store",
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new AdminApiError(response.status, body?.error ?? null);
  }
  return (await response.json()) as T;
}

// Answers of the routes in src/lib/server/routes/admin (kept in step by hand: the website doesn't
// import server code).
export type AdminMe = { admin: boolean };
export type AdminOverview = {
  queues: { shops: number; verifications: number; products: number; corrections: number; disputes: number };
  totals: { liveShops: number; publishedProducts: number; ordersLast7Days: number };
};
