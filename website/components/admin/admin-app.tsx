"use client";

import { SignIn, useAuth, useUser, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { NeemMark } from "@/components/brand";
import { adminFetch, type AdminMe } from "@/lib/admin-api";

export type AdminSection = "overview" | "shops" | "products" | "catalog" | "orders" | "disputes" | "reviews" | "users";

// The dashboard's places (PLAN.md 7.6). Those without a page yet show as "Soon" until they arrive.
const SECTIONS: { id: AdminSection; label: string; href?: string }[] = [
  { id: "overview", label: "Overview", href: "/admin" },
  { id: "shops", label: "Shops", href: "/admin/shops" },
  { id: "products", label: "New products", href: "/admin/products" },
  { id: "catalog", label: "Catalog", href: "/admin/catalog" },
  { id: "orders", label: "Orders", href: "/admin/orders" },
  { id: "disputes", label: "Disputes", href: "/admin/disputes" },
  { id: "reviews", label: "Reviews", href: "/admin/reviews" },
  { id: "users", label: "Users" },
];

type Access = { status: "checking" } | { status: "admin" } | { status: "denied" } | { status: "error" };

/** Signs the visitor in, checks they are a Neem admin with the Expo API, then shows the dashboard. */
export function AdminApp({ current, children }: { current: AdminSection; children: React.ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [access, setAccess] = useState<Access>({ status: "checking" });

  const check = useCallback(
    () =>
      adminFetch<AdminMe>("admin/me", getToken)
        .then((me) => setAccess({ status: me.admin ? "admin" : "denied" }))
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
  if (access.status === "denied") return <NoAccess onRetry={retry} />;
  if (access.status === "error") return <CheckFailed onRetry={retry} />;
  return <Shell current={current}>{children}</Shell>;
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <NeemMark size={30} />
      <div className="leading-tight">
        <div className="text-[13px] font-semibold tracking-[2px] text-wordmark">NEEM</div>
        <div className="text-[11px] font-medium uppercase tracking-[1.5px] text-foreground-muted">Admin</div>
      </div>
    </div>
  );
}

function Shell({ current, children }: { current: AdminSection; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1280px] flex-col gap-6 p-4 md:flex-row md:p-6">
      <aside className="glass glass-sheen flex shrink-0 flex-col gap-6 rounded-[24px] p-5 md:sticky md:top-6 md:h-[calc(100dvh-48px)] md:w-60">
        <div className="flex items-center justify-between">
          <Brand />
          <div className="md:hidden">
            <UserButton />
          </div>
        </div>
        <nav aria-label="Admin" className="-mx-1 flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
          {SECTIONS.map((section) => {
            const active = section.id === current;
            const base = "flex shrink-0 items-center justify-between gap-3 rounded-full px-4 py-2 text-[14px] font-medium transition-colors";
            if (!section.href)
              return (
                <span key={section.id} aria-disabled="true" className={`${base} cursor-default text-foreground-subtle`}>
                  {section.label}
                  <span className="glass-lite rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide">Soon</span>
                </span>
              );
            return (
              <Link
                key={section.id}
                href={section.href}
                aria-current={active ? "page" : undefined}
                className={`${base} ${active ? "bg-highlight text-heading" : "text-foreground-muted hover:bg-surface-muted hover:text-heading"}`}>
                {section.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden items-center gap-3 md:flex">
          <UserButton />
          <AccountEmail />
        </div>
      </aside>
      <main className="min-w-0 flex-1 py-2">{children}</main>
    </div>
  );
}

function AccountEmail() {
  const { user } = useUser();
  return <span className="truncate text-[12.5px] text-foreground-muted">{user?.primaryEmailAddress?.emailAddress}</span>;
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
      <div className="glass glass-sheen flex w-full max-w-[420px] flex-col items-center gap-3 rounded-[24px] p-8 text-center">
        <h1 className="font-display text-[26px] font-medium text-heading">{title}</h1>
        <p className="text-[14.5px] leading-relaxed text-foreground-muted">{body}</p>
        {children}
      </div>
    </Centered>
  );
}

function NoAccess({ onRetry }: { onRetry: () => void }) {
  const { signOut } = useAuth();
  return (
    <Notice title="No admin access" body="This account isn't a Neem admin. An admin can grant access from the app folder with npm run admin -- grant <email>, then Try again.">
      <AccountEmail />
      <div className="mt-2 flex flex-wrap justify-center gap-2.5">
        <button type="button" onClick={onRetry} className="btn-primary rounded-full px-5 py-2.5 text-[14px] font-semibold">
          Try again
        </button>
        <button
          type="button"
          onClick={() => signOut({ redirectUrl: "/admin" })}
          className="glass-lite rounded-full px-5 py-2.5 text-[14px] font-semibold text-heading transition-[filter] hover:brightness-105">
          Use another account
        </button>
      </div>
    </Notice>
  );
}

function CheckFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Notice title="Couldn't reach Neem" body="The admin check didn't get an answer from the Neem API. Check your connection and try again.">
      <button type="button" onClick={onRetry} className="btn-primary mt-2 rounded-full px-5 py-2.5 text-[14px] font-semibold">
        Try again
      </button>
    </Notice>
  );
}

/** The dashboard's outline while the session and the admin check load: no spinner (rule 6). */
function ShellSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="mx-auto flex min-h-dvh max-w-[1280px] flex-col gap-6 p-4 md:flex-row md:p-6">
      <div className="glass h-24 shrink-0 animate-pulse rounded-[24px] md:h-[calc(100dvh-48px)] md:w-60" />
      <div className="flex flex-1 flex-col gap-4 py-2">
        <div className="h-9 w-48 animate-pulse rounded-full bg-surface-muted" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-[22px] bg-surface-muted" />
          ))}
        </div>
      </div>
    </div>
  );
}
