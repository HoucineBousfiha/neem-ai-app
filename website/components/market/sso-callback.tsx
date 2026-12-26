"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";

import { returnPath } from "@/lib/market/return-path";

import { Skeleton } from "./parts";

/** Where Google or Apple comes back when it took the whole page (no window allowed): finishes, then returns to the page one was on. */
export function SsoCallback() {
  const next = returnPath(useSearchParams().get("next")) ?? "/market";
  const signIn = `/sign-in?next=${encodeURIComponent(next)}`;
  // Full loads: the page being returned to may be in another language.
  const go = (to: string) => window.location.replace(to);
  return (
    <>
      <Skeleton className="mx-auto h-[480px] w-full max-w-[440px] rounded-2xl" />
      <HandleSSOCallback navigateToApp={({ decorateUrl }) => go(decorateUrl(next))} navigateToSignIn={() => go(signIn)} navigateToSignUp={() => go(signIn)} />
    </>
  );
}
