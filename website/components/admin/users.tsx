"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { type AdminUser, type AdminUsersResponse, type AdminUserTab, adminFetch, formatMad, formatWhen } from "@/lib/admin-api";

import { Button, Card, Empty, Fact, ListSkeleton, LoadFailed, PageHeader, Pill, Tabs } from "./ui";

const TABS: { id: AdminUserTab; label: string }[] = [
  { id: "all", label: "Everyone" },
  { id: "sellers", label: "Sellers" },
  { id: "plus", label: "Neem Plus" },
];
const isTab = (value: string | null): value is AdminUserTab => TABS.some((tab) => tab.id === value);

const LANGUAGES: Record<string, string> = { en: "English", fr: "French", ar: "Arabic" };
const SHOP_STATUS: Record<string, string> = { draft: "draft", pending: "waiting for approval", approved: "live", rejected: "sent back", suspended: "suspended" };
const CREDIT: Record<AdminUser["freeSimulation"]["credit"], string> = {
  pending: "Being checked",
  granted: "Available",
  ineligible: "Not given (email already used)",
};

type Load = { status: "loading" } | { status: "ready"; items: AdminUser[] } | { status: "error" };

/**
 * Users (PLAN.md 7.2), read-only: find an account by email, name or account id to answer a buyer,
 * a seller or a Plus member. Admin access is granted with `npm run admin`, not here.
 */
export function UsersAdmin() {
  const { getToken } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: AdminUserTab = isTab(tabParam) ? tabParam : "all";
  const q = params.get("q") ?? "";
  const [draft, setDraft] = useState(q);
  const [users, setUsers] = useState<Load>({ status: "loading" });

  const fetchUsers = useCallback(() => {
    adminFetch<AdminUsersResponse>(`admin/users?${new URLSearchParams({ tab, ...(q ? { q } : {}) })}`, getToken)
      .then((data) => setUsers({ status: "ready", items: data.users }))
      .catch(() => setUsers({ status: "error" }));
  }, [tab, q, getToken]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const go = (nextTab: AdminUserTab, nextQ: string) => {
    if (nextTab === tab && nextQ === q) return;
    setUsers({ status: "loading" });
    const search = new URLSearchParams();
    if (nextTab !== "all") search.set("tab", nextTab);
    if (nextQ) search.set("q", nextQ);
    router.replace(search.size ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  const reload = () => {
    setUsers({ status: "loading" });
    fetchUsers();
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Users" intro="Look up an account to answer a buyer, a seller or a Neem Plus member. Admin access is granted with npm run admin." />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs tabs={TABS} current={tab} onChange={(next) => go(next, q)} />
        <form
          role="search"
          className="flex min-w-[260px] flex-1 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            go(tab, draft.trim());
          }}>
          <input
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Email, name or account id"
            aria-label="Search users"
            maxLength={120}
            className="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-2 text-[14px] text-foreground outline-none placeholder:text-foreground-subtle focus:border-mark"
          />
          <Button type="submit">Search</Button>
        </form>
      </div>
      {users.status === "loading" ? (
        <ListSkeleton />
      ) : users.status === "error" ? (
        <LoadFailed what="The accounts" onRetry={reload} />
      ) : users.items.length === 0 ? (
        <Empty text={q ? `No accounts match "${q}".` : { all: "No accounts yet.", sellers: "No sellers yet.", plus: "No Neem Plus members right now." }[tab]} />
      ) : (
        <div className="flex flex-col gap-4">
          {users.items.map((user) => (
            <UserCard key={user.id} user={user} />
          ))}
          {users.items.length >= 50 && <p className="text-center text-[13px] text-foreground-muted">Showing the 50 newest. Search to find others.</p>}
        </div>
      )}
    </div>
  );
}

function UserCard({ user }: { user: AdminUser }) {
  const plus = user.plus?.active
    ? `Active${user.plus.period ? `, ${user.plus.period}` : ""}${user.plus.expiresAt ? `, renews or ends ${formatWhen(user.plus.expiresAt)}` : ", no end date"}`
    : user.plus?.expiresAt
      ? `Ended ${formatWhen(user.plus.expiresAt)}`
      : "Never";
  return (
    <Card>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[17px] font-semibold text-heading">{user.name ?? user.email ?? "No name"}</h2>
          {user.plus?.active && <Pill tone="good">Neem Plus</Pill>}
          {user.admin && <Pill>Admin</Pill>}
          {user.deletedAt && <Pill tone="bad">Deleted {formatWhen(user.deletedAt)}</Pill>}
        </div>
        <p className="text-[13px] text-foreground-muted">
          {user.name && user.email ? `${user.email} · ` : ""}joined {formatWhen(user.joinedAt)}
          {user.locale ? ` · ${LANGUAGES[user.locale] ?? user.locale}` : ""}
        </p>
        <p className="font-mono text-[12px] text-foreground-subtle">{user.id}</p>
      </div>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Neem Plus">
          {plus}
          {user.plus?.store && <span className="block text-[12.5px] text-foreground-muted">{user.plus.store.replaceAll("_", " ").toLowerCase()}</span>}
        </Fact>
        <Fact label="Free simulation">{user.freeSimulation.completedAt ? `Used ${formatWhen(user.freeSimulation.completedAt)}` : CREDIT[user.freeSimulation.credit]}</Fact>
        <Fact label="Activity">
          {user.scans === 1 ? "1 scan" : `${user.scans} scans`} · {user.simulations === 1 ? "1 simulation" : `${user.simulations} simulations`}
        </Fact>
        <Fact label="Orders">
          {user.orders.count === 0 ? (
            "None"
          ) : !user.email ? (
            user.orders.count === 1 ? "1 order" : `${user.orders.count} orders`
          ) : (
            <Link href={`/admin/orders?tab=all&q=${encodeURIComponent(user.email)}`} className="text-mark hover:underline">
              {user.orders.count === 1 ? "1 order" : `${user.orders.count} orders`}
            </Link>
          )}
          {(user.orders.spent > 0 || user.orders.returns > 0) && (
            <span className="block text-[12.5px] text-foreground-muted">
              {[user.orders.spent > 0 ? `${formatMad(user.orders.spent)} delivered` : null, user.orders.returns > 0 ? (user.orders.returns === 1 ? "1 return" : `${user.orders.returns} returns`) : null].filter(Boolean).join(" · ")}
            </span>
          )}
        </Fact>
      </dl>
      {user.shop && (
        <p className="rounded-[14px] bg-surface-muted px-4 py-3 text-[13.5px] text-foreground">
          <span className="font-semibold text-heading">{user.shop.role === "owner" ? "Owns " : "Staff at "}</span>
          <Link href={`/admin/shops?tab=${user.shop.status}`} className="text-mark hover:underline">
            {user.shop.name}
          </Link>
          <span className="text-foreground-muted"> · {SHOP_STATUS[user.shop.status] ?? user.shop.status}</span>
        </p>
      )}
    </Card>
  );
}
