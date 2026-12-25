"use client";

import Link from "next/link";

import { type AdminUser, type AdminUsersResponse, type AdminUserTab, formatDay, formatMad, formatWhen } from "@/lib/admin-api";

import { useAdminData, useView } from "./data";
import { LANGUAGES, plural, SHOP_STATUS } from "./labels";
import { type Column, Copy, DataTable, Facts, Panel, Pill, SearchBox, Tabs, Toolbar } from "./ui";

const TABS: { id: AdminUserTab; label: string }[] = [
  { id: "all", label: "Everyone" },
  { id: "sellers", label: "Sellers" },
  { id: "plus", label: "Neem Plus" },
];
const CREDIT: Record<AdminUser["freeSimulation"]["credit"], string> = {
  pending: "Being checked",
  granted: "Available",
  ineligible: "Not given (email already used)",
};

const COLUMNS: Column<AdminUser>[] = [
  { key: "name", label: "Name", sort: (user) => user.name ?? user.email ?? "", render: (user) => <span className="font-medium text-heading">{user.name ?? user.email ?? "No name"}</span> },
  { key: "email", label: "Email", render: (user) => user.email ?? "—" },
  { key: "joined", label: "Joined", sort: (user) => user.joinedAt, render: (user) => formatDay(user.joinedAt), className: "whitespace-nowrap" },
  { key: "orders", label: "Orders", end: true, sort: (user) => user.orders.count, render: (user) => user.orders.count },
  { key: "spent", label: "Spent", end: true, sort: (user) => user.orders.spent, render: (user) => (user.orders.spent ? formatMad(user.orders.spent) : "—"), className: "whitespace-nowrap" },
  { key: "shop", label: "Shop", render: (user) => user.shop?.name ?? "—" },
  { key: "kind", label: "Account", render: (user) => <UserPills user={user} /> },
];

function UserPills({ user }: { user: AdminUser }) {
  return (
    <span className="flex flex-wrap gap-1">
      {user.admin && <Pill>Admin</Pill>}
      {user.plus?.active && <Pill tone="good">Neem Plus</Pill>}
      {user.deletedAt && <Pill tone="bad">Deleted</Pill>}
    </span>
  );
}

/** Users (PLAN.md 7.2), to read: find an account to answer a buyer, a seller or a Plus member. */
export function UsersAdmin() {
  const view = useView();
  const tab = TABS.find((option) => option.id === view.tab)?.id ?? "all";
  const { data, error, reload } = useAdminData<AdminUsersResponse>(`admin/users?${new URLSearchParams({ tab, ...(view.q ? { q: view.q } : {}) })}`);
  const selected = data?.users.find((user) => user.id === view.id) ?? null;
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <Tabs tabs={TABS} current={tab} onChange={(id) => view.set({ tab: id === "all" ? null : id, id: null })} />
        <SearchBox placeholder="Email, name or account id" />
      </Toolbar>
      <DataTable label="Users" columns={COLUMNS} rows={data?.users ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(user) => view.open(user.id)} limit={200} empty={view.q ? `No accounts match "${view.q}".` : { all: "No accounts yet.", sellers: "No sellers yet.", plus: "No Neem Plus members right now." }[tab]} />
      {selected && <UserPanel key={selected.id} user={selected} onClose={view.close} />}
    </div>
  );
}

function UserPanel({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const plus = user.plus?.active
    ? `Active${user.plus.period ? `, ${user.plus.period}` : ""}${user.plus.expiresAt ? `, renews or ends ${formatWhen(user.plus.expiresAt)}` : ", no end date"}`
    : user.plus?.expiresAt
      ? `Ended ${formatWhen(user.plus.expiresAt)}`
      : "Never";
  const orders = plural(user.orders.count, "order");
  return (
    <Panel title={user.name ?? user.email ?? "No name"} subtitle={`Joined ${formatWhen(user.joinedAt)}`} onClose={onClose}>
      <UserPills user={user} />
      <Facts
        items={[
          ["Email", user.email && <Copy text={user.email} />],
          ["Language", user.locale && (LANGUAGES[user.locale] ?? user.locale)],
          [
            "Orders",
            user.orders.count > 0 && user.email ? (
              <Link className="text-mark hover:underline" href={`/admin/orders?tab=all&q=${encodeURIComponent(user.email)}`}>
                {orders}
              </Link>
            ) : (
              orders
            ),
          ],
          ["Delivered", formatMad(user.orders.spent)],
          ["Returns", user.orders.returns],
          [
            "Shop",
            user.shop && (
              <>
                {user.shop.role === "owner" ? "Owns " : "Staff at "}
                <Link className="text-mark hover:underline" href={`/admin/shops?q=${encodeURIComponent(user.shop.name)}`}>
                  {user.shop.name}
                </Link>{" "}
                ({(SHOP_STATUS[user.shop.status]?.label ?? user.shop.status).toLowerCase()})
              </>
            ),
          ],
          ["Neem Plus", `${plus}${user.plus?.store ? ` (${user.plus.store.replaceAll("_", " ").toLowerCase()})` : ""}`],
          ["Free simulation", user.freeSimulation.completedAt ? `Used ${formatWhen(user.freeSimulation.completedAt)}` : CREDIT[user.freeSimulation.credit]],
          ["Skin scans", user.scans],
          ["Simulations", user.simulations],
          ["Deleted", user.deletedAt && formatWhen(user.deletedAt)],
          ["Account id", <Copy key="id" text={user.id} />],
        ]}
      />
      <p className="text-[12.5px] leading-relaxed text-foreground-muted">Accounts are read-only here. Admin access is given with npm run admin in the app folder.</p>
    </Panel>
  );
}
