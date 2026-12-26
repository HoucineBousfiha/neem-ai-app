"use client";

import { SignIn, useAuth, useUser, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { NeemMark } from "@/components/brand";
import { adminFetch, type AdminMe, type AdminOverview } from "@/lib/admin-api";

import { useLiveConnection } from "@/lib/live";

import { clearToast, forgetAdminData, refreshAdminData, useAdminBusy, useAdminData, useToast } from "./data";
import { useLiveAdmin } from "./live";
import { GlobalSearch } from "./global-search";
import { Icon, type IconName } from "./icons";
import { Button } from "./ui";

type Queue = keyof AdminOverview["queues"];
type Section = { label: string; href: string; icon: IconName; queue?: Queue };

// The dashboard's places (PLAN.md 7.6 and 7.9), by what they hold. A number says what waits.
const GROUPS: { label: string | null; sections: Section[] }[] = [
  {
    label: null,
    sections: [
      { label: "Overview", href: "/admin", icon: "home" },
      { label: "Reports", href: "/admin/reports", icon: "flag", queue: "reports" },
    ],
  },
  {
    label: "Sales",
    sections: [
      { label: "Orders", href: "/admin/orders", icon: "bag" },
      { label: "Disputes", href: "/admin/disputes", icon: "scale", queue: "disputes" },
    ],
  },
  {
    label: "Products",
    sections: [
      { label: "Catalog", href: "/admin/catalog", icon: "box" },
      { label: "To review", href: "/admin/products", icon: "check", queue: "products" },
      { label: "Corrections", href: "/admin/corrections", icon: "pencil", queue: "corrections" },
      { label: "Prices and stock", href: "/admin/offers", icon: "tag" },
      { label: "Brands", href: "/admin/brands", icon: "star" },
      { label: "Categories", href: "/admin/categories", icon: "grid" },
    ],
  },
  {
    label: "People",
    sections: [
      { label: "Shops", href: "/admin/shops", icon: "store", queue: "shops" },
      { label: "Badge requests", href: "/admin/badges", icon: "shield", queue: "verifications" },
      { label: "Users", href: "/admin/users", icon: "users" },
      { label: "Phone numbers", href: "/admin/phones", icon: "phone" },
      { label: "Reviews", href: "/admin/reviews", icon: "chat" },
    ],
  },
  {
    label: "System",
    sections: [
      { label: "Cities", href: "/admin/cities", icon: "pin" },
      { label: "Activity log", href: "/admin/activity", icon: "clock" },
    ],
  },
];
const SECTIONS = GROUPS.flatMap((group) => group.sections);

type Access = { status: "checking" } | { status: "admin" } | { status: "denied" } | { status: "error" };

/**
 * The dashboard's frame, in the layout: it signs the visitor in and checks they are a Neem admin once,
 * then stays as it is while sections change inside it.
 */
export function AdminApp({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  useLiveConnection();
  const [access, setAccess] = useState<Access>({ status: "checking" });
  useLiveAdmin(access.status === "admin");

  const check = useCallback(
    () =>
      adminFetch<AdminMe>("admin/me", getToken)
        .then((me) => setAccess({ status: me.admin ? "admin" : "denied" }))
        .catch(() => setAccess({ status: "error" })),
    [getToken],
  );

  useEffect(() => {
    if (!userId) return;
    void check();
    // Another account, or signed out: the last one's data goes, and access is asked again.
    return () => {
      forgetAdminData();
      setAccess({ status: "checking" });
    };
  }, [userId, check]);

  const retry = () => {
    setAccess({ status: "checking" });
    void check();
  };

  if (!isLoaded) return <Frame>{null}</Frame>;
  if (!isSignedIn) return <SignInScreen />;
  if (access.status === "checking") return <Frame>{null}</Frame>;
  if (access.status === "denied") return <NoAccess onRetry={retry} />;
  if (access.status === "error") return <CheckFailed onRetry={retry} />;
  return <Frame ready>{children}</Frame>;
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <NeemMark size={26} />
      <span className="text-[15px] font-semibold text-heading">Neem admin</span>
    </div>
  );
}

/** The sidebar at the edge, the header, and the section between them. `ready`: the admin is known. */
function Frame({ children, ready = false }: { children: React.ReactNode; ready?: boolean }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const { data: overview } = useAdminData<AdminOverview>(ready ? "admin/overview" : null);
  const current = SECTIONS.find((section) => section.href === pathname);

  return (
    // Pinned to the window: the page itself never scrolls, only the section does.
    <div className="fixed inset-0 flex overflow-hidden bg-background">
      {menu && <button type="button" aria-label="Close the menu" onClick={() => setMenu(false)} className="fixed inset-0 z-40 bg-black/40 lg:hidden" />}
      <aside className={`fixed inset-y-0 start-0 z-50 flex w-60 shrink-0 flex-col border-e border-line bg-surface transition-transform lg:static lg:translate-x-0 ${menu ? "translate-x-0" : "-translate-x-full"}`}>
        <Link href="/admin" onClick={() => setMenu(false)} className="flex h-14 shrink-0 items-center border-b border-line px-5">
          <Brand />
        </Link>
        <nav aria-label="Admin" className="relative flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-4">
          {GROUPS.map((group) => (
            <div key={group.label ?? "top"} className="flex flex-col gap-0.5">
              {group.label && <h2 className="px-2.5 pb-1 text-[12px] font-medium text-foreground-muted">{group.label}</h2>}
              {group.sections.map((section) => {
                const active = section === current;
                const waiting = section.queue ? overview?.queues[section.queue] : 0;
                return (
                  <Link
                    key={section.href}
                    href={section.href}
                    onClick={() => setMenu(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13.5px] font-medium transition-colors ${active ? "bg-highlight text-heading" : "text-foreground hover:bg-surface-muted"}`}>
                    <Icon name={section.icon} className={active ? "text-mark" : "text-foreground-muted"} />
                    <span className="flex-1 truncate">{section.label}</span>
                    {waiting ? (
                      <span className="rounded-md bg-brand px-1.5 py-px text-[11.5px] font-semibold tabular-nums text-on-brand">
                        {waiting}
                        <span className="sr-only"> waiting</span>
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="flex h-14 shrink-0 items-center gap-3 border-t border-line px-4">
          <UserButton />
          <AccountEmail />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4 lg:px-6">
          <button type="button" aria-label="Open the menu" onClick={() => setMenu(true)} className="-ms-1 grid size-9 cursor-pointer place-items-center rounded-lg text-heading hover:bg-surface-muted lg:hidden">
            <Icon name="menu" />
          </button>
          <h1 className="shrink-0 text-[16px] font-semibold text-heading">{current?.label ?? "Admin"}</h1>
          <div className="ms-auto flex min-w-0 flex-1 items-center justify-end gap-2">
            {ready && <GlobalSearch />}
            <RefreshButton disabled={!ready} />
          </div>
          <BusyBar />
        </header>
        <main className="relative flex-1 overflow-y-auto px-4 py-5 lg:px-6">{ready ? children : <FirstLoad />}</main>
      </div>
      <ToastHost />
    </div>
  );
}

/** Reads what is on screen again, and nothing else. */
function RefreshButton({ disabled }: { disabled: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={() => refreshAdminData()} aria-label="Refresh the data" title="Refresh the data" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-line text-foreground-muted hover:bg-surface-muted hover:text-heading disabled:opacity-50">
      <Icon name="refresh" />
    </button>
  );
}

/** A thin line under the header while data is being read. */
function BusyBar() {
  const busy = useAdminBusy();
  return <span aria-hidden className={`absolute inset-x-0 -bottom-px h-0.5 bg-mark transition-opacity duration-300 ${busy ? "animate-pulse opacity-100" : "opacity-0"}`} />;
}

function ToastHost() {
  const toast = useToast();
  useEffect(() => {
    if (toast?.tone !== "good") return;
    const timer = setTimeout(() => clearToast(toast.id), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center">
      {toast && (
        <div key={toast.id} role={toast.tone === "bad" ? "alert" : "status"} className="pointer-events-auto flex max-w-xl items-center gap-4 rounded-xl border border-line bg-surface px-4 py-3 text-[14px] text-foreground shadow-2xl">
          <span className={`size-2.5 shrink-0 rounded-full ${toast.tone === "good" ? "bg-mark" : "bg-danger"}`} aria-hidden />
          <span>{toast.text}</span>
          <button type="button" onClick={() => clearToast(toast.id)} className="cursor-pointer text-[13px] font-medium text-foreground-muted hover:text-heading">
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

function FirstLoad() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-4">
      <div className="h-9 w-72 max-w-full animate-pulse rounded-lg bg-surface-muted" />
      <div className="h-80 animate-pulse rounded-xl bg-surface-muted" />
    </div>
  );
}

function AccountEmail() {
  const { user } = useUser();
  return <span className="truncate text-[12.5px] text-foreground-muted">{user?.primaryEmailAddress?.emailAddress}</span>;
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-background p-6">{children}</div>;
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
      <div className="flex w-full max-w-[420px] flex-col items-center gap-3 rounded-xl border border-line bg-surface p-8 text-center">
        <h1 className="text-[20px] font-semibold text-heading">{title}</h1>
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
        <Button kind="primary" onClick={onRetry}>
          Try again
        </Button>
        <Button onClick={() => signOut({ redirectUrl: "/admin" })}>Use another account</Button>
      </div>
    </Notice>
  );
}

function CheckFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Notice title="Couldn't reach Neem" body="The admin check didn't get an answer from the Neem API. Check your connection and try again.">
      <div className="mt-2">
        <Button kind="primary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </Notice>
  );
}
