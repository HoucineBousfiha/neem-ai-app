import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { createContext, type ReactNode, use, useCallback, useEffect, useState } from "react";

import type { MeResponse } from "@/lib/server/routes/me";
import i18n, { currentLanguage } from "@/i18n";
import { useApi } from "@/lib/api";
import { aboutMe, useLive } from "@/lib/live";
import { clearCheckpoint } from "@/lib/free-flow-checkpoint";

export type Account = MeResponse;

type State =
  | { userId: string; status: "loading" }
  | { userId: string; status: "ready"; account: Account }
  | { userId: string; status: "error" };

// A result belongs to one user and one load attempt; anything else reads as loading.
type Result = { userId: string; attempt: number } & ({ status: "ready"; account: Account } | { status: "error" });

type AccountContextValue = {
  /** "signed-out" when there is no session; otherwise the signed-in user's server-side account. */
  state: { status: "signed-out" } | State;
  /** Re-reads the account without leaving the current screen (e.g. after spending a credit). */
  refresh: () => Promise<void>;
  /** Shows a change the app is saving on the server right away (e.g. the chosen face). */
  patch: (changes: Partial<Account>) => void;
  /** Starts over after an error: sync, then wait for the decision again. */
  retry: () => void;
  /** When the user saved their free simulation (null if they haven't). */
  savedSimulationAt: number | null;
  /**
   * Saves the free simulation and leaves the flow for Home right away. The server records it (and
   * uses the credit) once, so the flow never comes back: not after a relaunch, nor when Plus ends.
   */
  finishFreeSimulation: () => void;
};

const AccountContext = createContext<AccountContextValue | null>(null);

// When the sign-in sync couldn't run inline it is queued (Inngest): poll quickly, then back off,
// for up to ~30 seconds.
const POLL_DELAYS_MS = [400, 600, 800, 1000, 1000, 1500, 1500, 2000, 2000, 2000, 3000, 3000, 3000, 3000, 3000, 3000];

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  });

export function AccountProvider({ children }: { children: ReactNode }) {
  const { isSignedIn, userId } = useAuth();
  const api = useApi();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const fetchAccount = useCallback(async () => {
    const response = await api("/api/me", { headers: { "Cache-Control": "no-cache" } });
    return (await response.json()) as Account;
  }, [api]);

  useEffect(() => {
    if (!isSignedIn || !userId) return;
    const controller = new AbortController();
    const { signal } = controller;

    // Traced in Sentry: how long users wait for their account (sync + polling for the free credit decision).
    void Sentry.startSpan({ name: "Load account", op: "app.account.load" }, async (span) => {
      // Mirror the Clerk profile and app language into Neon and decide the free credit, in one
      // request that returns the account: a new user goes straight to their first screen. Runs on
      // every launch (it also covers local dev, where Clerk's webhook can't reach the dev server).
      try {
        const response = await api("/api/me", { method: "POST", json: { locale: currentLanguage() } });
        const account = (await response.json()) as Account;
        if (signal.aborted) return span.setAttribute("account.outcome", "aborted");
        if (account.freeCreditStatus !== "pending") {
          span.setAttributes({ "account.outcome": "ready", "account.polls": 0 });
          setResult({ userId, attempt, status: "ready", account });
          return;
        }
      } catch (err) {
        console.warn("User sync failed:", err);
      }

      // The sync was queued instead (or the request failed): poll until the account is decided.
      let lastError: unknown = null;
      for (const [poll, delay] of POLL_DELAYS_MS.entries()) {
        await sleep(delay, signal);
        if (signal.aborted) return span.setAttribute("account.outcome", "aborted");
        try {
          const account = await fetchAccount();
          if (signal.aborted) return span.setAttribute("account.outcome", "aborted");
          if (account.freeCreditStatus !== "pending") {
            span.setAttributes({ "account.outcome": "ready", "account.polls": poll + 1 });
            setResult({ userId, attempt, status: "ready", account });
            return;
          }
        } catch (err) {
          // Polling retries on its own: log the first failure only, not one line per attempt.
          if (lastError === null) console.warn("Account fetch failed, retrying:", err);
          lastError = err;
        }
      }
      span.setAttribute("account.outcome", signal.aborted ? "aborted" : "timeout");
      span.setStatus({ code: 2, message: "deadline_exceeded" });
      if (signal.aborted) return;
      // One report per load that gave up, with the last cause attached.
      Sentry.captureException(lastError ?? new Error("Account still pending after polling"), {
        tags: { area: "account-load" },
      });
      setResult({ userId, attempt, status: "error" });
    });

    return () => controller.abort();
  }, [isSignedIn, userId, api, fetchAccount, attempt]);

  // The server writes billing emails in the app language: tell it when the language changes
  // (English ↔ French doesn't restart the app, so the launch sync above wouldn't see it).
  useEffect(() => {
    if (!isSignedIn) return;
    const onLanguageChanged = () => {
      api("/api/me", { method: "POST", json: { locale: currentLanguage() } }).catch(() => {
        // Not critical: the next launch syncs it.
      });
    };
    i18n.on("languageChanged", onLanguageChanged);
    return () => i18n.off("languageChanged", onLanguageChanged);
  }, [isSignedIn, api]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const account = await fetchAccount();
    setResult((current) =>
      current?.userId === userId && current.status === "ready" ? { ...current, account } : current,
    );
  }, [userId, fetchAccount]);

  // Plus started or ended, the name changed on the website.
  useLive((change) => {
    if (aboutMe(change, "account", "admin")) void refresh().catch(() => {});
  });

  const patch = useCallback(
    (changes: Partial<Account>) =>
      setResult((current) => {
        if (!current || current.userId !== userId || current.status !== "ready") return current;
        return { ...current, account: { ...current.account, ...changes } };
      }),
    [userId],
  );

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const [saved, setSaved] = useState<{ userId: string; at: number } | null>(null);
  const finishFreeSimulation = useCallback(() => {
    if (!userId) return;
    setSaved({ userId, at: Date.now() });
    // Leave for Home now; record it on the server in the background. The call is idempotent, so
    // retrying is safe. If it still fails, the flow reopens on the next launch to be saved again.
    void (async () => {
      for (const delay of [0, 1000, 3000, 8000]) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        try {
          await api("/api/me/free-simulation", { method: "POST" });
          // Recorded: the flow won't open again, so there's no place in it to come back to. (Until
          // then the checkpoint stays, so a flow that reopens lands back on routine setup.)
          clearCheckpoint(userId);
          return;
        } catch (err) {
          if (delay === 8000) Sentry.captureException(err, { tags: { area: "free-simulation" } });
        }
      }
    })();
  }, [userId, api]);
  const completedAt =
    result && result.userId === userId && result.status === "ready" ? result.account.freeSimulationCompletedAt : null;
  const serverCompletedAt = completedAt ? Date.parse(completedAt) : null;
  const savedSimulationAt = saved && saved.userId === userId ? saved.at : serverCompletedAt;

  const value: AccountContextValue = {
    state:
      !isSignedIn || !userId
        ? { status: "signed-out" }
        : result?.userId === userId && result.attempt === attempt
          ? result.status === "ready" && saved !== null && saved.userId === userId
            ? { ...result, account: { ...result.account, freeSimulation: false } }
            : result
          : { userId, status: "loading" },
    refresh,
    patch,
    retry,
    savedSimulationAt,
    finishFreeSimulation,
  };

  return <AccountContext value={value}>{children}</AccountContext>;
}

export function useAccount() {
  const value = use(AccountContext);
  if (!value) throw new Error("useAccount must be used inside <AccountProvider>");
  return value;
}
