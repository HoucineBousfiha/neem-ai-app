"use client";

import { useAuth, useUser, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

import { AccountForm } from "@/components/account/account-form";
import { CookieLine } from "@/components/cookie-line";
import { NeemMark, Wordmark } from "@/components/brand";
import { ArrowRightIcon, BoxIcon, CartIcon, ChatIcon, HomeIcon, SalesIcon, StoreIcon } from "@/components/icons";
import { PRIMARY, SECONDARY, ShopLogo, Skeleton } from "@/components/market/parts";
import { SiteBar } from "@/components/market/top-bar";
import { ensureAccount } from "@/lib/account";
import { chatsPath, useChats } from "@/lib/chat/store";
import type { Category, City } from "@/lib/data/marketplace";
import { useLive, useLiveConnection } from "@/lib/live";
import { type Locale, stripLocale } from "@/lib/i18n";
import { refreshResources } from "@/lib/market/resource";
import { apiFetch, type MyShop, type MyShopResponse, type ShopOrdersResponse } from "@/lib/seller/api";
import type { SellerStrings } from "@/lib/seller/translate";

import { type SellerApi, SellerProvider, ShopData, useSeller, useShopData } from "./seller-context";
import { ShopForm } from "./shop-form";

export type SellerSection = "overview" | "orders" | "messages" | "products" | "promotions" | "sales" | "shop";

type Access = { status: "checking" } | { status: "ready"; shop: MyShop | null } | { status: "error" };

/**
 * The seller area (PLAN.md 7.6): signs the visitor in, finds the shop they run (owner or staff) with
 * the same API as the app, then shows the section; an account without a shop can open one here. In
 * the page's language, mirrored in Arabic. It sits in the layout, so the sidebar, the shop and its
 * products stay while sections change.
 */
export function SellerApp({ children, ...base }: { locale: Locale; strings: SellerStrings; cities: City[]; categories: Category[]; children: React.ReactNode }) {
  return (
    <SellerProvider {...base}>
      <Gate>{children}</Gate>
    </SellerProvider>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  useLiveConnection();
  const [access, setAccess] = useState<Access>({ status: "checking" });
  const api = useCallback<SellerApi>((path, init) => apiFetch(path, getToken, init), [getToken]);

  const check = useCallback(
    () =>
      api<MyShopResponse>("my-shop")
        .then(async ({ shop }) => {
          // One made on the website may be new to Neem, which must know it before it opens a shop.
          if (!shop) await ensureAccount(getToken);
          setAccess({ status: "ready", shop });
        })
        .catch(() => setAccess({ status: "error" })),
    [api, getToken],
  );
  useEffect(() => {
    if (isSignedIn) check();
  }, [isSignedIn, check]);

  if (!isLoaded) return <ShellSkeleton />;
  if (!isSignedIn)
    return (
      <Suspense fallback={<ShellSkeleton />}>
        <SignInScreen />
      </Suspense>
    );
  if (access.status === "checking") return <ShellSkeleton />;
  if (access.status === "error")
    return (
      <CheckFailed
        onRetry={() => {
          setAccess({ status: "checking" });
          check();
        }}
      />
    );
  return (
    <ShopData key={userId} api={api} userId={userId} initial={access.shop}>
      <Shell account={<UserButton />} email={<AccountEmail />}>
        {children}
      </Shell>
    </ShopData>
  );
}

/** The frame around the sections. A longer form (`StepFrame`) takes the whole page instead. */
export function Shell({ account, email, children }: { account: React.ReactNode; email?: React.ReactNode; children: React.ReactNode }) {
  const { t, w, href } = useSeller();
  const { api, shop, fresh, setFresh } = useShopData();
  const pathname = stripLocale(usePathname());
  const [opening, setOpening] = useState(false);
  const slug = shop?.slug;
  const { unread } = useChats("shop", slug !== undefined);

  // How many orders wait, next to Orders on every page; the Orders page keeps it right after that.
  useEffect(() => {
    if (slug === undefined || fresh !== null) return;
    api<ShopOrdersResponse>("my-shop/orders?tab=new")
      .then(({ counts }) => setFresh(counts.new))
      .catch(() => {});
  }, [api, slug, fresh, setFresh]);

  // Orders and the overview read them themselves. A shop gone (the owner removed this person) asks nothing.
  useLive((change) => {
    if (slug !== undefined && (change === null || (change.scope === "shop" && change.what === "chats"))) void refreshResources(chatsPath("shop"));
    if (slug === undefined || pathname === "/seller" || pathname.startsWith("/seller/orders")) return;
    if (change === null || (change.scope === "shop" && change.what === "orders"))
      api<ShopOrdersResponse>("my-shop/orders?tab=new")
        .then(({ counts }) => setFresh(counts.new))
        .catch(() => {});
  });

  if (!shop) return opening ? <ShopForm onClose={() => setOpening(false)} /> : <NoShop account={account} email={email} onOpen={() => setOpening(true)} />;
  if (pathname.endsWith("/products/add") || pathname.endsWith("/products/import") || pathname.endsWith("/promotions/new")) return children;

  const sections = [
    { path: "/seller", label: w.nav.overview, Icon: HomeIcon, count: 0 },
    { path: "/seller/orders", label: w.nav.orders, Icon: CartIcon, count: fresh ?? 0 },
    { path: "/seller/messages", label: w.nav.messages, Icon: ChatIcon, count: unread },
    { path: "/seller/products", label: w.nav.products, Icon: BoxIcon, count: 0 },
    { path: "/seller/sales", label: w.nav.sales, Icon: SalesIcon, count: 0 },
    { path: "/seller/shop", label: w.nav.shop, Icon: StoreIcon, count: 0 },
  ];
  const current = sections.findLast((section) => pathname === section.path || pathname.startsWith(`${section.path}/`));
  const badge = (count: number, className: string) => count > 0 && <span className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11.5px] font-semibold text-on-brand tabular-nums ${className}`}>{count}</span>;

  return (
    <Frame>
      <div className="flex flex-1 flex-col md:flex-row">
        <aside className="shrink-0 border-line bg-surface max-md:border-b md:w-[248px] md:border-e">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 md:sticky md:top-0 md:h-dvh md:max-h-[calc(100dvh-40px)] md:flex-col md:items-stretch md:gap-6 md:px-3 md:py-5">
            <Link href={href("/seller")} className="hidden items-center gap-2 px-2 md:flex" dir="ltr" aria-label={`Neem, ${w.area}`}>
              <NeemMark size={32} />
              <Wordmark className="text-[20px]" />
            </Link>
            <div className="flex min-w-0 items-center gap-3 md:px-2">
              <ShopLogo name={shop.name} path={null} size={40} />
              <span className="min-w-0 leading-tight">
                <span dir="auto" className="block truncate text-[15px] font-semibold text-heading rtl:text-right">
                  {shop.name}
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-foreground-muted">{shop.role === "owner" ? t("market.team.owner") : t("market.team.member")}</span>
              </span>
            </div>
            <nav aria-label={w.sectionsLabel} className="hidden md:block">
              <ul className="space-y-1">
                {sections.map((section) => {
                  const on = section === current;
                  return (
                    <li key={section.path}>
                      <Link href={href(section.path)} aria-current={on ? "page" : undefined} className={`flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] ${on ? "bg-highlight font-semibold text-heading" : "font-medium text-foreground hover:bg-surface-muted hover:text-heading"}`}>
                        <section.Icon size={20} className={on ? "text-mark" : "text-foreground-muted"} />
                        <span className="flex-1">{section.label}</span>
                        {badge(section.count, "")}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="flex shrink-0 items-center gap-3 md:mt-auto md:flex-col md:items-stretch md:gap-4 md:border-t md:border-line md:px-2 md:pt-4">
              <Link href={href("/market")} className="hidden items-center gap-1.5 text-[14px] font-medium text-mark underline-offset-4 hover:underline md:flex">
                {w.seeMarket} <ArrowRightIcon size={14} className="rtl:-scale-x-100" />
              </Link>
              <div className="flex min-w-0 items-center gap-3">
                {account}
                <span className="hidden min-w-0 md:block">{email}</span>
              </div>
            </div>
          </div>
        </aside>
        <main id="content" className="min-w-0 flex-1 px-4 pt-6 pb-24 sm:px-6 md:pb-14 lg:px-10 lg:pt-8">
          <div className="mx-auto w-full max-w-[1180px]">{children}</div>
        </main>
      </div>
      <nav aria-label={w.sectionsLabel} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="mx-auto flex h-[59px] max-w-[560px]">
          {sections.map((section) => {
            const on = section === current;
            return (
              <li key={section.path} className="min-w-0 flex-auto">
                <Link href={href(section.path)} aria-current={on ? "page" : undefined} className={`flex h-full flex-col items-center justify-center gap-1 px-0.5 text-[11px] max-[340px]:text-[10px] ${on ? "font-semibold text-mark" : "font-medium text-foreground-muted"}`}>
                  <span className="relative">
                    <section.Icon size={22} strokeWidth={on ? 2 : 1.6} />
                    {badge(section.count, "absolute -end-3 -top-2")}
                  </span>
                  <span className="max-w-full truncate">{section.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </Frame>
  );
}

/** The site's green bar (language, appearance) above the seller area, as above the shop. */
function Frame({ children }: { children: React.ReactNode }) {
  const { t, w } = useSeller();
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-foreground">
      <SiteBar full short={w.area} long={t("market.myShop.openHint")} skip={w.skip} language={w.language} />
      {children}
    </div>
  );
}

function AccountEmail() {
  const { user } = useUser();
  return (
    <span dir="ltr" className="block truncate text-[13px] text-foreground-muted">
      {user?.primaryEmailAddress?.emailAddress}
    </span>
  );
}

function Brand() {
  const { w, href } = useSeller();
  return (
    <Link href={href("/market")} dir="ltr" className="flex items-center gap-2.5" aria-label={`Neem, ${w.seeMarket}`}>
      <NeemMark size={40} />
      <Wordmark className="text-[26px]" />
    </Link>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <Frame>
      <main id="content" className="flex flex-1 flex-col items-center justify-center gap-8 p-6">
        {children}
      </main>
    </Frame>
  );
}

/** Sign in, or create an account to open a shop; both come back to the page that was asked for. */
function SignInScreen() {
  const { locale, href, auth } = useSeller();
  const here = href(stripLocale(usePathname()));
  return (
    <Centered>
      <Brand />
      <div className="w-full max-w-[440px] rounded-2xl border border-line bg-surface p-5 text-start sm:p-8">
        {/* Signed in, the gate above shows the shop by itself. */}
        <AccountForm locale={locale} strings={auth} onDone={() => {}} returnTo={here} />
      </div>
      <CookieLine className="max-w-[440px] text-center" />
    </Centered>
  );
}

function Message({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <Centered>
      <Brand />
      <div className="flex w-full max-w-[480px] flex-col items-center gap-3 rounded-xl border border-line bg-surface p-6 text-center sm:p-8">
        <h1 className="text-[26px] leading-tight font-semibold text-heading">{title}</h1>
        <p className="text-[15px] leading-relaxed text-foreground-muted">{body}</p>
        {children}
      </div>
    </Centered>
  );
}

function NoShop({ account, email, onOpen }: { account: React.ReactNode; email?: React.ReactNode; onOpen: () => void }) {
  const { t, w } = useSeller();
  return (
    <Message title={w.noShopTitle} body={w.noShopBody}>
      <button type="button" onClick={onOpen} className={`${PRIMARY} mt-3 w-full`}>
        {t("market.myShop.open")}
      </button>
      <div className="mt-2 flex max-w-full items-center gap-3">
        {account}
        {email}
      </div>
    </Message>
  );
}

function CheckFailed({ onRetry }: { onRetry: () => void }) {
  const { t, w } = useSeller();
  return (
    <Message title={w.checkFailedTitle} body={w.checkFailedBody}>
      <button type="button" onClick={onRetry} className={`${SECONDARY} mt-3`}>
        {t("market.myShop.tryAgain")}
      </button>
    </Message>
  );
}

/** The area's outline while the session and the shop load: no spinner (rule 6). */
export function ShellSkeleton() {
  return (
    <Frame>
      <div aria-busy="true" className="flex flex-1 flex-col md:flex-row">
        <div className="h-[61px] shrink-0 border-line bg-surface max-md:border-b md:h-auto md:w-[248px] md:border-e" />
        <div className="flex-1 px-4 pt-6 sm:px-6 lg:px-10 lg:pt-8">
          <div className="mx-auto w-full max-w-[1180px]">
            <Skeleton className="h-10 w-56" />
            <Skeleton className="mt-8 h-[280px] rounded-xl" />
          </div>
        </div>
      </div>
    </Frame>
  );
}
