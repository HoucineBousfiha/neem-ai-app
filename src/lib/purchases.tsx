import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { createContext, type ReactNode, use, useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import Purchases, {
  type CustomerInfo,
  LOG_LEVEL,
  type PurchasesError,
  type PurchasesOffering,
  type PurchasesPackage,
} from "react-native-purchases";

import type { MeResponse } from "@/app/api/me+api";
import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { PLUS_ENTITLEMENT } from "@/lib/plus";
import type { PlanId } from "@/lib/pro-plans";

/**
 * The RevenueCat public SDK key. Development builds use the Test Store key when it is set: its
 * purchase sheet simulates success, failure and cancel without any store account. Release builds
 * always use the store keys (RevenueCat crashes a release build on purpose with a Test Store key).
 */
const API_KEY =
  (__DEV__ && process.env.EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY) ||
  Platform.select({
    ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY,
    android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
  }) ||
  "";

if (!API_KEY) console.warn("RevenueCat API key is not set: Neem Plus purchases are unavailable");

// configure() runs once per app process; later sign-ins switch the customer with logIn(). The native
// SDK outlives a JavaScript reload (a language change restarts the app's JavaScript, as does a reload
// in development), so the first setup after one finds it configured already and only identifies the user.
let configured = false;
// The first setup, while it runs: the offerings wait for it.
let setup: Promise<void> | null = null;

// The SDK logs its own recoverable errors (e.g. "subscriber was not found" while it syncs attributes
// at the same moment it creates a new customer, then retries) with console.error, which opens
// LogBox in development. Keep them as warnings; failures that matter reach Sentry from the calls below.
Purchases.setLogHandler((level, message) => {
  if (level === LOG_LEVEL.ERROR || level === LOG_LEVEL.WARN) console.warn(`[RevenueCat] ${message}`);
  else if (__DEV__ && level === LOG_LEVEL.INFO) console.log(`[RevenueCat] ${message}`);
});

export type Plan = {
  id: PlanId;
  package: PurchasesPackage;
  /** Store price in the store's currency, formatted by the app in its own language. */
  price: number;
  currency: string;
  months: number;
};

export type Offer =
  | { status: "loading" }
  | { status: "ready"; yearly: Plan | null; monthly: Plan | null }
  /** No key, no network, or no current offering with an annual or monthly package. */
  | { status: "error" };

export type PurchaseResult = "purchased" | "cancelled" | "pending";

/** The active Plus entitlement as the store sees it, for the profile's plan row. */
export type PlusDetails = { expiresAt: string | null; willRenew: boolean; managementURL: string | null };

type PurchasesContextValue = {
  /** Plus according to the SDK (the device's view, instant after a purchase). */
  storePlus: boolean;
  plusDetails: PlusDetails | null;
  offer: Offer;
  reloadOffer: () => void;
  purchase: (plan: Plan) => Promise<PurchaseResult>;
  /** True when the restore found an active Plus subscription. */
  restore: () => Promise<boolean>;
  /** Opens the store's subscription settings; false when there is nowhere to send the user. */
  manage: () => Promise<boolean>;
};

// After queueing a sync, poll the account until the server has Plus too (~15 s), then give up:
// the app already shows Plus from the store, and the webhook catches the server up in any case.
const SYNC_POLL_MS = [800, 1000, 1500, 2000, 2500, 3000, 4000];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const PurchasesContext = createContext<PurchasesContextValue | null>(null);

/**
 * The Plus entitlement while it is active at `now`. The SDK computes `active` when it fetches, so
 * a CustomerInfo kept in state would otherwise still say Plus after the period has ended.
 */
function plusOf(info: CustomerInfo | null, now = Date.now()) {
  const plus = info?.entitlements.active[PLUS_ENTITLEMENT];
  if (!plus) return null;
  const expiresAt = plus.expirationDate ? Date.parse(plus.expirationDate) : null;
  return expiresAt === null || expiresAt > now ? plus : null;
}

// Back in the foreground, re-read the plan at most this often.
const FOREGROUND_REFRESH_MS = 60_000;
// setTimeout's longest delay (~24.8 days); longer periods re-arm when the timer fires.
const MAX_TIMER_MS = 2_147_483_647;

function planFrom(id: PlanId, pkg: PurchasesPackage | null | undefined): Plan | null {
  if (!pkg) return null;
  return { id, package: pkg, price: pkg.product.price, currency: pkg.product.currencyCode, months: id === "yearly" ? 12 : 1 };
}

function offerFrom(offering: PurchasesOffering | null): Offer {
  if (!offering) return { status: "error" };
  const yearly = planFrom("yearly", offering.annual);
  const monthly = planFrom("monthly", offering.monthly);
  return yearly || monthly ? { status: "ready", yearly, monthly } : { status: "error" };
}

const isPurchasesError = (err: unknown): err is PurchasesError =>
  typeof err === "object" && err !== null && "code" in err && "userInfo" in err;

/**
 * RevenueCat for the signed-in user: the customer is the Clerk user id, so purchases follow the
 * account across devices and the server can ask RevenueCat about the same id. Mount inside
 * AccountProvider: after a purchase it asks the server to re-read the entitlement, then refreshes
 * the account.
 */
export function PurchasesProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const { state, refresh } = useAccount();
  const api = useApi();
  const [customer, setCustomer] = useState<{ userId: string; info: CustomerInfo } | null>(null);
  // The plans loaded for one user and one attempt; anything else reads as loading.
  const [offer, setOffer] = useState<{ userId: string; attempt: number; offer: Offer } | null>(null);
  const [offerAttempt, setOfferAttempt] = useState(0);
  // The user RevenueCat is currently identified as; listener updates for anyone else are dropped.
  const activeUser = useRef<string | null>(null);

  // Signed out (log out, or the session ended after "Delete account"): stop acting as that customer.
  // Otherwise the SDK keeps syncing data for them, which fails with "subscriber not found" once
  // the account deletion has removed them from RevenueCat, and the next person on this phone would
  // start out as the previous account until they sign in.
  useEffect(() => {
    if (!API_KEY || userId || !configured || !activeUser.current) return;
    activeUser.current = null;
    void (async () => {
      try {
        if (!(await Purchases.isAnonymous())) await Purchases.logOut();
      } catch (err) {
        console.warn("RevenueCat log out failed:", err);
      }
    })();
  }, [userId]);

  // Identify the customer, then load their entitlements and the plans.
  useEffect(() => {
    if (!API_KEY || !userId) return;
    let cancelled = false;

    void (async () => {
      try {
        if (!configured) {
          // Assigned before the first await, so the offerings effect (same commit) can wait for it.
          setup ??= (async () => {
            if (await Purchases.isConfigured()) await Purchases.logIn(userId);
            else Purchases.configure({ apiKey: API_KEY, appUserID: userId });
            configured = true;
            Purchases.addCustomerInfoUpdateListener((info) => {
              const current = activeUser.current;
              if (current && info.originalAppUserId === current) setCustomer({ userId: current, info });
            });
          })().finally(() => {
            setup = null;
          });
          await setup;
        } else {
          await Purchases.logIn(userId);
        }
        activeUser.current = userId;
        const info = await Purchases.getCustomerInfo();
        if (!cancelled) setCustomer({ userId, info });
      } catch (err) {
        console.warn("RevenueCat identify failed:", err);
        Sentry.captureException(err, { tags: { area: "billing" } });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!API_KEY || !userId) return;
    let cancelled = false;
    const attempt = offerAttempt;

    void (async () => {
      // getOfferings needs configure(), which the effect above starts in the same commit.
      let next: Offer;
      try {
        await setup;
        if (!configured) throw new Error("RevenueCat is not configured");
        next = offerFrom((await Purchases.getOfferings()).current);
      } catch (err) {
        console.warn("RevenueCat offerings failed:", err);
        next = { status: "error" };
      }
      if (!cancelled) setOffer({ userId, attempt, offer: next });
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, offerAttempt]);

  const info = customer && customer.userId === userId ? customer.info : null;
  // When Plus was last checked against the clock: moves at expiry and on return to the app.
  const [clock, setClock] = useState(() => Date.now());
  const plus = plusOf(info, clock);
  const plusExpiresAt = info?.entitlements.active[PLUS_ENTITLEMENT]?.expirationDate ?? null;

  /**
   * Re-reads the plan from the store and the server, e.g. when the period ends: a renewal keeps
   * Plus, otherwise the user is back on Neem Free. Neither touches credits or the free simulation.
   */
  const recheckPlan = useCallback(
    async (fresh: boolean) => {
      setClock(Date.now());
      if (configured && activeUser.current) {
        try {
          // At expiry the SDK's cache still holds the old period; ask RevenueCat for the renewal.
          if (fresh) await Purchases.invalidateCustomerInfoCache();
          const next = await Purchases.getCustomerInfo();
          setCustomer({ userId: activeUser.current, info: next });
        } catch (err) {
          console.warn("RevenueCat customer refresh failed:", err);
        }
      }
      await refresh().catch((err) => console.warn("Account refresh failed:", err));
      setClock(Date.now());
    },
    [refresh],
  );

  // Plus ends (or renews) at a known moment: check the plan right then, not on the next launch.
  useEffect(() => {
    // Only while the period is still ahead of the last check: once it has ended without a renewal,
    // the user is on Free and the foreground check takes over (no timer loop on an old date).
    if (!plusExpiresAt || Date.parse(plusExpiresAt) <= clock) return;
    const delay = Date.parse(plusExpiresAt) - Date.now() + 1000;
    const timer = setTimeout(() => void recheckPlan(delay <= MAX_TIMER_MS), Math.max(0, Math.min(delay, MAX_TIMER_MS)));
    return () => clearTimeout(timer);
  }, [plusExpiresAt, clock, recheckPlan]);

  // Timers don't run in the background: catch up when the user comes back to the app.
  const lastForegroundCheck = useRef(0);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active" || !userId || Date.now() - lastForegroundCheck.current < FOREGROUND_REFRESH_MS) return;
      lastForegroundCheck.current = Date.now();
      void recheckPlan(false);
    });
    return () => subscription.remove();
  }, [userId, recheckPlan]);

  /**
   * Queues a server-side re-read of the entitlement (Inngest), then reloads the account once the
   * server agrees. Runs in the background: callers don't wait for it.
   */
  const syncServer = useCallback(
    async (reason: "purchase" | "restore" | "heal", expectPlus: boolean) => {
      try {
        await api("/api/billing/sync", { method: "POST", json: { reason } });
        if (expectPlus) {
          for (const delay of SYNC_POLL_MS) {
            await sleep(delay);
            const me = (await (await api("/api/me", { headers: { "Cache-Control": "no-cache" } })).json()) as MeResponse;
            if (me.isPro) break;
          }
        }
        await refresh();
      } catch (err) {
        console.warn("Billing sync failed:", err);
      }
    },
    [api, refresh],
  );

  // The store says Plus but the account doesn't (a renewal or purchase on another device before
  // its webhook): ask the server to catch up, once per user.
  const serverPro = state.status === "ready" && state.account.isPro;
  const healed = useRef<string | null>(null);
  useEffect(() => {
    if (!userId || !plus || state.status !== "ready" || serverPro || healed.current === userId) return;
    healed.current = userId;
    void syncServer("heal", true);
  }, [userId, plus, state.status, serverPro, syncServer]);

  const purchase = useCallback(
    async (plan: Plan): Promise<PurchaseResult> => {
      // The billing trail in Sentry Logs: every attempt and how it ended (errors also become issues).
      const log = (outcome: string) => Sentry.logger.info(`Purchase ${outcome}`, { area: "billing", plan: plan.id, product: plan.package.product.identifier });
      try {
        log("started");
        const { customerInfo } = await Purchases.purchasePackage(plan.package);
        if (activeUser.current) setCustomer({ userId: activeUser.current, info: customerInfo });
        if (!plusOf(customerInfo)) {
          log("pending");
          return "pending";
        }
        log("completed");
        void syncServer("purchase", true);
        return "purchased";
      } catch (err) {
        if (isPurchasesError(err)) {
          if (err.code === Purchases.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) {
            log("cancelled");
            return "cancelled";
          }
          // Ask to Buy, or a payment the bank still has to approve: Plus arrives with the webhook.
          if (err.code === Purchases.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) {
            log("pending");
            return "pending";
          }
        }
        log("failed");
        Sentry.captureException(err, { tags: { area: "billing", action: "purchase" }, extra: { plan: plan.id } });
        throw err;
      }
    },
    [syncServer],
  );

  const restore = useCallback(async () => {
    try {
      const restored = await Purchases.restorePurchases();
      if (activeUser.current) setCustomer({ userId: activeUser.current, info: restored });
      const active = plusOf(restored) !== null;
      Sentry.logger.info(active ? "Restore found Neem Plus" : "Restore found nothing", { area: "billing" });
      void syncServer("restore", active);
      return active;
    } catch (err) {
      Sentry.captureException(err, { tags: { area: "billing", action: "restore" } });
      throw err;
    }
  }, [syncServer]);

  const managementURL = info?.managementURL ?? null;
  const manage = useCallback(async () => {
    try {
      // iOS shows the App Store's own subscription sheet without leaving the app.
      if (Platform.OS === "ios" && configured) {
        await Purchases.showManageSubscriptions();
        return true;
      }
      if (managementURL) {
        await Linking.openURL(managementURL);
        return true;
      }
    } catch (err) {
      console.warn("Manage subscription failed:", err);
    }
    return false;
  }, [managementURL]);

  const reloadOffer = useCallback(() => setOfferAttempt((n) => n + 1), []);

  const value: PurchasesContextValue = {
    storePlus: plus !== null,
    plusDetails: plus ? { expiresAt: plus.expirationDate, willRenew: plus.willRenew, managementURL } : null,
    offer: !API_KEY
      ? { status: "error" }
      : offer && offer.userId === userId && offer.attempt === offerAttempt
        ? offer.offer
        : { status: "loading" },
    reloadOffer,
    purchase,
    restore,
    manage,
  };

  return <PurchasesContext value={value}>{children}</PurchasesContext>;
}

export function usePurchases() {
  const value = use(PurchasesContext);
  if (!value) throw new Error("usePurchases must be used inside <PurchasesProvider>");
  return value;
}

/**
 * Neem Plus for the UI: the server's mirror, or the store right after a purchase (before the
 * server has heard of it). The server still checks on its own before any paid action.
 */
/**
 * Known to be on Neem Free: the account has loaded and there is no Plus (false while loading, so
 * nothing is locked before it's certain).
 */
export function useIsFree() {
  const { state } = useAccount();
  const plus = usePlus();
  return state.status === "ready" && !plus;
}

export function usePlus() {
  const { state } = useAccount();
  const { storePlus } = usePurchases();
  return (state.status === "ready" && state.account.isPro) || storePlus;
}
