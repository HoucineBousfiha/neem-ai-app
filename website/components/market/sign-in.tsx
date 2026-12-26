"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { AccountForm } from "@/components/account/account-form";
import { returnPath } from "@/lib/market/return-path";

import { useMarket } from "./context";
import { CARD, Skeleton } from "./parts";

/** Sign-in as a page, for a link from outside (an email): inside the site it is a pop-up (`requireAccount`). */
export function SignInPage() {
  const { locale, href, auth } = useMarket();
  const { isLoaded, isSignedIn } = useAuth();
  const router = useRouter();
  const to = returnPath(useSearchParams().get("next")) ?? href("/account");
  useEffect(() => {
    if (isSignedIn) router.replace(to);
  }, [isSignedIn, router, to]);
  if (!isLoaded || isSignedIn) return <Skeleton className="mx-auto h-[480px] w-full max-w-[440px] rounded-2xl" />;
  return (
    <div className={`${CARD} mx-auto w-full max-w-[440px] rounded-2xl p-5 sm:p-8`}>
      <AccountForm locale={locale} strings={auth} onDone={() => {}} returnTo={to} />
    </div>
  );
}
