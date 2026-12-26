"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { AccountForms } from "@/components/account-forms";
import { returnPath } from "@/lib/market/return-path";

import { useMarket } from "./context";
import { Skeleton } from "./parts";

/** The marketplace's sign-in: an order's list, an order or a team's invitation leads here and gets the person back. */
export function SignInPage() {
  const { locale, href } = useMarket();
  const { isLoaded, isSignedIn } = useAuth();
  const router = useRouter();
  const to = returnPath(useSearchParams().get("next")) ?? href("/orders");
  useEffect(() => {
    if (isSignedIn) router.replace(to);
  }, [isSignedIn, router, to]);
  if (!isLoaded || isSignedIn) return <Skeleton className="mx-auto h-[420px] w-full max-w-[400px] rounded-xl" />;
  return <AccountForms locale={locale} here={href(`/sign-in?next=${encodeURIComponent(to)}`)} to={to} />;
}
