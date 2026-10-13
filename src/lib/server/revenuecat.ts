// Server-only: import from API routes and Inngest functions, never from app screens.
import { PLUS_ENTITLEMENT } from "@/lib/plus";

const API_URL = "https://api.revenuecat.com/v2";
const secretKey = process.env.REVENUECAT_SECRET_API_KEY;
const projectId = process.env.REVENUECAT_PROJECT_ID;

/**
 * False until the RevenueCat project exists and its v2 secret key is in .env. Billing still works
 * in the app without it (the SDK knows the entitlement); only the server-side mirror waits for it.
 */
export const revenueCatConfigured = Boolean(secretKey && projectId);

export class RevenueCatError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T | null> {
  if (!revenueCatConfigured) throw new Error("REVENUECAT_SECRET_API_KEY or REVENUECAT_PROJECT_ID is not set");
  const response = await fetch(`${API_URL}/projects/${projectId}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${secretKey}`, Accept: "application/json", ...init.headers },
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new RevenueCatError(response.status, `RevenueCat ${init.method ?? "GET"} ${path}: ${response.status} ${await response.text()}`);
  }
  return response.status === 204 ? null : ((await response.json()) as T);
}

type List<T> = { items: T[]; next_page: string | null };

// Customers carry entitlement ids ("entl…"), not lookup keys: resolve "plus" once per server process.
let plusEntitlementId: Promise<string | null> | null = null;

function getPlusEntitlementId() {
  plusEntitlementId ??= request<List<{ id: string; lookup_key: string }>>("/entitlements?limit=100")
    .then((list) => list?.items.find((item) => item.lookup_key === PLUS_ENTITLEMENT)?.id ?? null)
    .then((id) => {
      if (!id) throw new Error(`No "${PLUS_ENTITLEMENT}" entitlement in the RevenueCat project`);
      return id;
    })
    .catch((err) => {
      plusEntitlementId = null; // try again next time
      throw err;
    });
  return plusEntitlementId;
}

export type PlusStatus = { isPro: boolean; expiresAt: Date | null };

/** Whether RevenueCat currently grants the user Neem Plus. The app user id is the Clerk user id. */
export async function fetchPlusStatus(userId: string): Promise<PlusStatus> {
  const [entitlementId, customer] = await Promise.all([
    getPlusEntitlementId(),
    request<{ active_entitlements: List<{ entitlement_id: string; expires_at: number | null }> }>(
      `/customers/${encodeURIComponent(userId)}`,
    ),
  ]);
  // No customer yet: the user never opened a purchase flow.
  const plus = customer?.active_entitlements.items.find((item) => item.entitlement_id === entitlementId);
  if (!plus) return { isPro: false, expiresAt: null };
  const expiresAt = plus.expires_at === null ? null : new Date(plus.expires_at);
  return { isPro: expiresAt === null || expiresAt.getTime() > Date.now(), expiresAt };
}

/** Removes the customer and their personal data from RevenueCat (account deletion). */
export async function deleteRevenueCatCustomer(userId: string) {
  await request(`/customers/${encodeURIComponent(userId)}`, { method: "DELETE" });
}
