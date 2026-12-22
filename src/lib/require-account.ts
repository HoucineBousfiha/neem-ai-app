import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { useCallback, useEffect } from "react";

import { type Account, useAccount } from "@/lib/account";

// Guests browse, fill a cart and order without an account; a few actions need one (Simulate,
// Favorites, Open your shop; PLAN.md 7.2). useRequireAccount runs such an action at once for a
// signed-in account, or opens sign-in and runs it as soon as the new account is ready, so the
// visitor lands exactly where they were going instead of starting over.

type PendingAction = { run: (account: Account) => void; at: number };

/** A sign-in that was walked away from shouldn't fire its action much later. */
const PENDING_FOR_MS = 15 * 60 * 1000;

let pending: PendingAction | null = null;

/** Forgets the action waiting for sign-in (e.g. the visitor left sign-in without signing in). */
export function clearPendingAction() {
  pending = null;
}

export function useRequireAccount() {
  const { isSignedIn } = useAuth();
  const { state } = useAccount();

  return useCallback(
    (run: (account: Account) => void) => {
      if (isSignedIn && state.status === "ready") return run(state.account);
      pending = { run, at: Date.now() };
      // Signed in but still loading: it runs once the account is ready (usePendingAccountAction).
      if (!isSignedIn) router.push("/sign-in");
    },
    [isSignedIn, state],
  );
}

/** Mounted once at the root: runs the waiting action when the account becomes ready. */
export function usePendingAccountAction() {
  const { state } = useAccount();
  useEffect(() => {
    if (state.status === "signed-out") return;
    if (state.status !== "ready" || !pending) return;
    const action = pending;
    pending = null;
    if (Date.now() - action.at > PENDING_FOR_MS) return;
    // After the sign-in screens have closed (their guard changed with the session), on the next
    // frame. Not cancelled by a re-render: the action is already taken off the queue.
    const account = state.account;
    requestAnimationFrame(() => action.run(account));
  }, [state]);
}
