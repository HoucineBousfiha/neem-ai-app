"use client";

import { SignIn, useAuth, useUser, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { NeemMark } from "@/components/brand";
import { LANGUAGE_NAMES, LOCALES, type Locale, localeHref } from "@/lib/i18n";
import { apiFetch, type MyShopResponse } from "@/lib/seller/api";
import type { SellerStrings } from "@/lib/seller/translate";

import { SellerProvider, useSeller } from "./seller-context";

export type SellerSection = "overview" | "orders";

type Shop = NonNullable<MyShopResponse["shop"]>;
type Access = { status: "checking" } | { status: "ready"; shop: Shop } | { status: "no_shop" } | { status: "error" };

/**
 * The seller area (PLAN.md 7.6): signs the visitor in, finds the shop they run (owner or staff) with
 * the same API as the app, then shows the section. In the page's language, mirrored in Arabic. It
 * sits in the layout, so the sidebar and the shop stay while sections change.
 */
export function SellerApp({ locale, strings, children }: { locale: Locale; strings: SellerStrings; children: React.ReactNode }) {
  return (
    <SellerProvider locale={locale} strings={strings}>
      <Gate locale={locale} strings={strings}>
        {children}
      </Gate>
    </SellerProvider>
  );
}

function Gate({ locale, strings, children }: { locale: Locale; strings: SellerStrings; children: React.ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [access, setAccess] = useState<Access>({ status: "checking" });

  const check = useCallback(
    () =>
      apiFetch<MyShopResponse>("my-shop", getToken)
        .then(({ shop }) => setAccess(shop ? { status: "ready", shop } : { status: "no_shop" }))
        .catch(() => setAccess({ status: "error" })),
    [getToken],
  );

  useEffect(() => {
    if (isSignedIn) check();
  }, [isSignedIn, check]);

  const retry = () => {
    setAccess({ status: "checking" });
    check();
  };

  if (!isLoaded) return <ShellSkeleton />;
  if (!isSignedIn) return <SignInScreen />;
  if (access.status === "checking") return <ShellSkeleton />;
  if (access.status === "no_shop") return <NoShop onRetry={retry} />;
  if (access.status === "error") return <CheckFailed onRetry={retry} />;
  return (
    <SellerProvider locale={locale} strings={strings} shop={access.shop}>
      <Shell>{children}</Shell>
    </SellerProvider>
  );
}

function Brand() {
  const { w, shop } = useSeller();
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <NeemMark size={30} />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[13px] font-semibold tracking-[1px] text-wordmark">{shop?.name ?? "NEEM"}</div>
        <div className="text-[11px] font-medium uppercase tracking-[1.5px] text-foreground-muted">{w.area}</div>
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { w, href } = useSeller();
  const pathname = usePathname();
  const sections: { id: SellerSection; label: string; path: string }[] = [
    { id: "overview", label: w.nav.overview, path: "/seller" },
    { id: "orders", label: w.nav.orders, path: "/seller/orders" },
  ];
  const current = pathname.endsWith("/orders") ? sections[1] : sections[0];
  return (
    <div className="flex min-h-dvh flex-col bg-background md:flex-row">
      <aside className="sticky top-0 z-30 flex shrink-0 flex-col gap-3 border-b border-line bg-surface px-3 pt-3 md:h-dvh md:w-60 md:gap-5 md:border-b-0 md:border-e md:py-4">
        <div className="flex items-center justify-between gap-3 px-2">
          <Brand />
          <div className="md:hidden">
            <UserButton />
          </div>
        </div>
        <nav aria-label={w.sectionsLabel} className="flex gap-1 overflow-x-auto pb-2 md:flex-col md:overflow-visible md:pb-0">
          {sections.map((section) => {
            const active = section === current;
            return (
              <Link
                key={section.id}
                href={href(section.path)}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center rounded-lg px-3 py-2 text-[14px] font-medium transition-colors ${active ? "bg-highlight text-heading" : "text-foreground hover:bg-surface-muted"}`}>
                {section.label}
              </Link>
            );
          })}
        </nav>
        <p className="hidden px-3 text-[12.5px] leading-relaxed text-foreground-muted md:block">{w.appOnly}</p>
        <div className="mt-auto hidden flex-col gap-4 px-2 md:flex">
          <Languages path={current.path} />
          <div className="flex items-center gap-3">
            <UserButton />
            <AccountEmail />
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
    </div>
  );
}

/** The same page in the other languages. */
function Languages({ path }: { path: string }) {
  const { locale } = useSeller();
  return (
    <div className="-mx-1 flex flex-wrap gap-0.5">
      {LOCALES.map((l) => (
        <Link
          key={l}
          href={localeHref(l, path)}
          lang={l}
          aria-current={l === locale ? "true" : undefined}
          className={`rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors ${l === locale ? "bg-surface-muted text-heading" : "text-foreground-muted hover:text-heading"}`}>
          {LANGUAGE_NAMES[l]}
        </Link>
      ))}
    </div>
  );
}

function AccountEmail() {
  const { user } = useUser();
  return (
    <span dir="ltr" className="truncate text-[12.5px] text-foreground-muted">
      {user?.primaryEmailAddress?.emailAddress}
    </span>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col items-center justify-center gap-8 p-6">{children}</div>;
}

function SignInScreen() {
  return (
    <Centered>
      <Brand />
      <SignIn routing="hash" />
    </Centered>
  );
}

function Notice({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <Centered>
      <Brand />
      <div className="flex w-full max-w-[440px] flex-col items-center gap-3 rounded-xl border border-line bg-surface p-8 text-center">
        <h1 className="text-[26px] font-semibold text-heading">{title}</h1>
        <p className="text-[14.5px] leading-relaxed text-foreground-muted">{body}</p>
        {children}
      </div>
    </Centered>
  );
}

function NoShop({ onRetry }: { onRetry: () => void }) {
  const { w, t, href } = useSeller();
  const { signOut } = useAuth();
  return (
    <Notice title={w.noShopTitle} body={w.noShopBody}>
      <AccountEmail />
      <div className="mt-2 flex flex-wrap justify-center gap-2.5">
        <button type="button" onClick={onRetry} className="btn-primary rounded-full px-5 py-2.5 text-[14px] font-semibold">
          {t("market.myShop.tryAgain")}
        </button>
        <button
          type="button"
          onClick={() => signOut({ redirectUrl: href("/seller") })}
          className="border border-line bg-surface rounded-full px-5 py-2.5 text-[14px] font-semibold text-heading transition-colors hover:bg-surface-muted">
          {w.useAnother}
        </button>
      </div>
    </Notice>
  );
}

function CheckFailed({ onRetry }: { onRetry: () => void }) {
  const { w, t } = useSeller();
  return (
    <Notice title={w.checkFailedTitle} body={w.checkFailedBody}>
      <button type="button" onClick={onRetry} className="btn-primary mt-2 rounded-full px-5 py-2.5 text-[14px] font-semibold">
        {t("market.myShop.tryAgain")}
      </button>
    </Notice>
  );
}

/** The area's outline while the session and the shop load: no spinner (rule 6). */
function ShellSkeleton() {
  return (
    <div aria-busy="true" className="flex min-h-dvh flex-col bg-background md:flex-row">
      <div className="h-24 shrink-0 border-line bg-surface max-md:border-b md:h-dvh md:w-60 md:border-e" />
      <div className="flex flex-1 flex-col gap-4 px-4 py-6 md:px-8">
        <div className="h-9 w-48 animate-pulse rounded-lg bg-surface-muted" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-xl bg-surface-muted" />
          ))}
        </div>
      </div>
    </div>
  );
}
