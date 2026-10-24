import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import * as Application from "expo-application";
import { createContext, type ReactNode, use, useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import Purchases, {
  type CustomerInfo,
  LOG_LEVEL,
  type PurchasesError,
  type PurchasesOffering,
  type PurchasesPackage,
} from "react-native-purchases";

import type { MeResponse } from "@/lib/server/routes/me";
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
// Log in and log out run one at a time, in the order they were asked for: a sign-out that lands
// while a logIn is still running can't leave the SDK on the previous account.
let identityQueue: Promise<unknown> = Promise.resolve();

function queueIdentity<T>(op: () => Promise<T>): Promise<T> {
  const next = identityQueue.then(op, op);
  identityQueue = next.catch(() => undefined);
  return next;
}

/** Configures the SDK as `userId` on first use, else switches the customer to them. */
async function identify(userId: string, onUpdate: (info: CustomerInfo) => void) {
  if (!configured && (await Purchases.isConfigured())) {
    configured = true;
    Purchases.addCustomerInfoUpdateListener(onUpdate);
  }
  if (configured) {
    await Purchases.logIn(userId);
  } else {
    Purchases.configure({ apiKey: API_KEY, appUserID: userId });
    configured = true;
    Purchases.addCustomerInfoUpdateListener(onUpdate);
  }
}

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

/** "owned": Plus was already active, so nothing was bought (no second subscription on Google Play). */
export type PurchaseResult = "purchased" | "cancelled" | "pending" | "owned";

/** Why a purchase or restore failed, for the message the app shows (`billing-alerts.ts`). */
export type BillingFailure =
  /** Offline or the store timed out: nothing was charged. */
  | "network"
  /** In-app purchases are turned off on the device (Screen Time, parental controls, work profile). */
  | "notAllowed"
  /** The store account's subscription belongs to another app user: Restore moves it here. */
  | "ownedElsewhere"
  /** The store refused or failed: product unavailable, payment invalid, store down. */
  | "store"
  | "unknown";

export class BillingError extends Error {
  constructor(
    readonly failure: BillingFailure,
    readonly cause: unknown,
  ) {
    super(`Billing failed (${failure})`);
  }
}

/** The active Plus entitlement as the store sees it, for the profile's plan row. */
export type PlusDetails = {
  expiresAt: string | null;
  willRenew: boolean;
  /** The store couldn't charge the renewal: Plus stays on during the grace period, if any. */
  billingIssue: boolean;
  managementURL: string | null;
};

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

const CODE = Purchases.PURCHASES_ERROR_CODE;

function failureOf(err: unknown): BillingFailure {
  if (!isPurchasesError(err)) return "unknown";
  switch (err.code) {
    case CODE.NETWORK_ERROR:
    case CODE.OFFLINE_CONNECTION_ERROR:
    case CODE.PRODUCT_REQUEST_TIMED_OUT_ERROR:
      return "network";
    case CODE.PURCHASE_NOT_ALLOWED_ERROR:
    case CODE.INSUFFICIENT_PERMISSIONS_ERROR:
      return "notAllowed";
    case CODE.PRODUCT_ALREADY_PURCHASED_ERROR:
    case CODE.RECEIPT_ALREADY_IN_USE_ERROR:
    case CODE.RECEIPT_IN_USE_BY_OTHER_SUBSCRIBER_ERROR:
      return "ownedElsewhere";
    case CODE.STORE_PROBLEM_ERROR:
    case CODE.PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR:
    case CODE.PURCHASE_INVALID_ERROR:
    case CODE.TEST_STORE_SIMULATED_PURCHASE_ERROR:
      return "store";
    default:
      return "unknown";
  }
}

/** Failures the user or their device explains (and the Test Store's simulated one): logged, not issues. */
const expectedFailure = (err: unknown, failure: BillingFailure) =>
  failure === "network" ||
  failure === "notAllowed" ||
  failure === "ownedElsewhere" ||
  (isPurchasesError(err) && err.code === CODE.TEST_STORE_SIMULATED_PURCHASE_ERROR);

// Subscription settings for each store, when RevenueCat has no management URL for the customer.
const APP_STORE_SUBSCRIPTIONS = "https://apps.apple.com/account/subscriptions";
const playSubscriptions = (productId: string | null) =>
  `https://play.google.com/store/account/subscriptions?package=${Application.applicationId ?? ""}${productId ? `&sku=${encodeURIComponent(productId.split(":")[0])}` : ""}`;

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
  // The user RevenueCat is currently identified as (null while switching): listener updates arrive
  // only for the SDK's current customer, so they're kept for this user and dropped mid-switch.
  // (Not matched on originalAppUserId: after a sign-out on this phone, RevenueCat aliases the next
  // account to an anonymous id, which then stays its original id.)
  const activeUser = useRef<string | null>(null);
  // The signed-in user, for queued identity work that may run after the session has changed.
  const wantedUser = useRef<string | null>(null);

  /**
   * Identifies RevenueCat as `id`, after any log in or log out already queued. False when the session
   * has moved on to someone else by then. Rejects when RevenueCat can't be reached.
   */
  const identifyAs = useCallback(
    (id: string) =>
      queueIdentity(async () => {
        if (wantedUser.current !== id) return false;
        if (activeUser.current === id) return true;
        activeUser.current = null;
        await identify(id, (info) => {
          const current = activeUser.current;
          if (current) setCustomer({ userId: current, info });
        });
        activeUser.current = id;
        return true;
      }),
    [],
  );

  // Identify the customer, then load their entitlements; signed out, stop acting as that customer.
  useEffect(() => {
    wantedUser.current = userId ?? null;
    if (!API_KEY) return;

    if (!userId) {
      // Log out, or the session ended after "Delete account". Otherwise the SDK keeps syncing data
      // for them, which fails with "subscriber not found" once the account deletion has removed them
      // from RevenueCat, and the next person on this phone would start out as the previous account.
      activeUser.current = null;
      void queueIdentity(async () => {
        if (wantedUser.current !== null || !(configured || (await Purchases.isConfigured()))) return;
        try {
          if (!(await Purchases.isAnonymous())) await Purchases.logOut();
        } catch (err) {
          console.warn("RevenueCat log out failed:", err);
        }
      });
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        if (!(await identifyAs(userId))) return;
        const info = await Purchases.getCustomerInfo();
        if (!cancelled) setCustomer({ userId, info });
      } catch (err) {
        // Offline at launch, typically: the foreground check, the plans' Try again and any purchase
        // or restore identify again before they go on.
        console.warn("RevenueCat identify failed:", err);
        if (!expectedFailure(err, failureOf(err))) Sentry.captureException(err, { tags: { area: "billing" } });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, identifyAs]);

  useEffect(() => {
    if (!API_KEY || !userId) return;
    let cancelled = false;
    const attempt = offerAttempt;

    void (async () => {
      let next: Offer;
      try {
        // getOfferings needs configure(); a retry also identifies again if that failed before.
        await identifyAs(userId).catch(() => false);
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
  }, [userId, offerAttempt, identifyAs]);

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
      if (API_KEY && userId) {
        try {
          if (await identifyAs(userId)) {
            // At expiry the SDK's cache still holds the old period; ask RevenueCat for the renewal.
            if (fresh) await Purchases.invalidateCustomerInfoCache();
            const next = await Purchases.getCustomerInfo();
            setCustomer({ userId, info: next });
          }
        } catch (err) {
          console.warn("RevenueCat customer refresh failed:", err);
        }
      }
      await refresh().catch((err) => console.warn("Account refresh failed:", err));
      setClock(Date.now());
    },
    [userId, identifyAs, refresh],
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

  /** Makes sure the SDK is this user's customer before money moves: never buy for someone else. */
  const ensureIdentified = useCallback(async () => {
    if (!API_KEY || !userId || !(await identifyAs(userId))) throw new Error("RevenueCat is not identified as the signed-in user");
    return userId;
  }, [userId, identifyAs]);

  const purchase = useCallback(
    async (plan: Plan): Promise<PurchaseResult> => {
      // The billing trail in Sentry Logs: every attempt and how it ended (unexpected errors also become issues).
      const log = (outcome: string, extra: Record<string, string> = {}) =>
        Sentry.logger.info(`Purchase ${outcome}`, { area: "billing", plan: plan.id, product: plan.package.product.identifier, ...extra });
      try {
        log("started");
        const id = await ensureIdentified();
        // Already on Plus (e.g. the paywall opened before the server caught up): buying again would
        // start a second, parallel subscription on Google Play. Plan changes go through the store.
        const current = plusOf(await Purchases.getCustomerInfo());
        if (current) {
          log("skipped: already Plus", { owned: current.productIdentifier });
          return "owned";
        }
        const { customerInfo } = await Purchases.purchasePackage(plan.package);
        setCustomer({ userId: id, info: customerInfo });
        if (!plusOf(customerInfo)) {
          // The store took the payment but no Plus: usually the product isn't attached to the
          // "plus" entitlement in RevenueCat. The webhook and the sync below still catch up.
          Sentry.captureMessage("Purchase completed without the Plus entitlement", {
            level: "warning",
            tags: { area: "billing", action: "purchase" },
            extra: { plan: plan.id, product: plan.package.product.identifier },
          });
          log("pending");
          void syncServer("purchase", false);
          return "pending";
        }
        log("completed");
        void syncServer("purchase", true);
        return "purchased";
      } catch (err) {
        if (isPurchasesError(err)) {
          if (err.code === CODE.PURCHASE_CANCELLED_ERROR) {
            log("cancelled");
            return "cancelled";
          }
          // Ask to Buy, or a payment the bank still has to approve: Plus arrives with the webhook.
          if (err.code === CODE.PAYMENT_PENDING_ERROR) {
            log("pending");
            return "pending";
          }
        }
        const failure = failureOf(err);
        log("failed", { failure, code: isPurchasesError(err) ? String(err.code) : "none" });
        if (!expectedFailure(err, failure)) {
          Sentry.captureException(err, { tags: { area: "billing", action: "purchase", failure }, extra: { plan: plan.id } });
        }
        throw new BillingError(failure, err);
      }
    },
    [ensureIdentified, syncServer],
  );

  const restore = useCallback(async () => {
    try {
      const id = await ensureIdentified();
      const restored = await Purchases.restorePurchases();
      setCustomer({ userId: id, info: restored });
      const active = plusOf(restored) !== null;
      Sentry.logger.info(active ? "Restore found Neem Plus" : "Restore found nothing", { area: "billing" });
      void syncServer("restore", active);
      return active;
    } catch (err) {
      // No App Store receipt on this device at all (a new phone, a sandbox account): nothing to restore.
      if (isPurchasesError(err) && err.code === CODE.MISSING_RECEIPT_FILE_ERROR) {
        Sentry.logger.info("Restore found nothing", { area: "billing", receipt: "missing" });
        return false;
      }
      const failure = failureOf(err);
      Sentry.logger.info("Restore failed", { area: "billing", failure });
      if (!expectedFailure(err, failure)) Sentry.captureException(err, { tags: { area: "billing", action: "restore", failure } });
      throw new BillingError(failure, err);
    }
  }, [ensureIdentified, syncServer]);

  const managementURL = info?.managementURL ?? null;
  const plusStore = plus?.store ?? null;
  const plusProduct = plus?.productIdentifier ?? null;
  const manage = useCallback(async () => {
    try {
      // iOS shows the App Store's own subscription sheet without leaving the app, for App Store
      // subscriptions (one bought on Google Play is managed there, through its management URL).
      if (Platform.OS === "ios" && configured && (plusStore === "APP_STORE" || plusStore === null)) {
        await Purchases.showManageSubscriptions();
        return true;
      }
      const url =
        managementURL ??
        (plusStore === "APP_STORE" ? APP_STORE_SUBSCRIPTIONS : null) ??
        (plusStore === "PLAY_STORE" || (plusStore === null && Platform.OS === "android") ? playSubscriptions(plusProduct) : null);
      // Promotional grants and the Test Store have nothing to manage.
      if (url) {
        await Linking.openURL(url);
        return true;
      }
    } catch (err) {
      console.warn("Manage subscription failed:", err);
    }
    return false;
  }, [managementURL, plusStore, plusProduct]);

  const reloadOffer = useCallback(() => setOfferAttempt((n) => n + 1), []);

  const value: PurchasesContextValue = {
    storePlus: plus !== null,
    plusDetails: plus
      ? { expiresAt: plus.expirationDate, willRenew: plus.willRenew, billingIssue: plus.billingIssueDetectedAt !== null, managementURL }
      : null,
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
