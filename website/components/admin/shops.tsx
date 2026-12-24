"use client";

import { useAuth } from "@clerk/nextjs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import {
  adminFetch,
  adminPost,
  type AdminShop,
  type AdminShopsResponse,
  type AdminShopTab,
  type AdminVerification,
  type AdminVerificationsResponse,
  formatMad,
  formatWhen,
  type ShopActionName,
} from "@/lib/admin-api";
import { formatMoroccanPhone } from "@/neem/shared/marketplace/phone";

import { Button, Card, Empty, Fact, type Flash, FlashBanner, failureText, ListSkeleton, LoadFailed, PageHeader, Pill, ReasonForm, Tabs } from "./ui";

type Tab = AdminShopTab | "badges";

const TABS: { id: Tab; label: string }[] = [
  { id: "pending", label: "To approve" },
  { id: "badges", label: "Badge requests" },
  { id: "approved", label: "Live" },
  { id: "suspended", label: "Suspended" },
  { id: "rejected", label: "Rejected" },
];
const isTab = (value: string | null): value is Tab => TABS.some((tab) => tab.id === value);

type Load<T> = { status: "loading" } | { status: "ready"; items: T[] } | { status: "error" };

/**
 * Shops (PLAN.md 7.2): shops sent for approval, Verified badge requests, and the live, suspended and
 * rejected shops with what an admin can do to each. The tab is kept in the address (?tab=).
 */
export function ShopsAdmin() {
  const { getToken } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: Tab = isTab(tabParam) ? tabParam : "pending";
  const [shops, setShops] = useState<Load<AdminShop>>({ status: "loading" });
  const [badges, setBadges] = useState<Load<AdminVerification>>({ status: "loading" });
  const [flash, setFlash] = useState<Flash>(null);
  const say = (tone: "good" | "bad", text: string) => setFlash({ tone, text, id: Date.now() });

  const fetchTab = useCallback(() => {
    if (tab === "badges") {
      adminFetch<AdminVerificationsResponse>("admin/verifications", getToken)
        .then((data) => setBadges({ status: "ready", items: data.verifications }))
        .catch(() => setBadges({ status: "error" }));
    } else {
      adminFetch<AdminShopsResponse>(`admin/shops?tab=${tab}`, getToken)
        .then((data) => setShops({ status: "ready", items: data.shops }))
        .catch(() => setShops({ status: "error" }));
    }
  }, [tab, getToken]);

  useEffect(() => {
    fetchTab();
  }, [fetchTab]);

  const reload = () => {
    if (tab === "badges") setBadges({ status: "loading" });
    else setShops({ status: "loading" });
    fetchTab();
  };

  const changeTab = (next: Tab) => {
    if (next === tab) return;
    setFlash(null);
    // The other list shows its outline until the new tab's answer arrives.
    if (next === "badges") setBadges({ status: "loading" });
    else setShops({ status: "loading" });
    router.replace(next === "pending" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  };

  /** Takes an item out of the list at once, sends the decision, and puts it back if it fails. */
  const decide = <T extends { id: string }>(setList: React.Dispatch<React.SetStateAction<Load<T>>>, item: T, send: () => Promise<unknown>, done: string, what: string) => {
    setList((current) => (current.status === "ready" ? { status: "ready", items: current.items.filter((other) => other.id !== item.id) } : current));
    say("good", done);
    send().catch((err: unknown) => {
      setList((current) => (current.status === "ready" ? { status: "ready", items: [item, ...current.items] } : current));
      say("bad", failureText(err, what));
    });
  };

  const reviewShop = (shop: AdminShop, decision: "approved" | "rejected", note?: string) =>
    decide(setShops, shop, () => adminPost(`admin/shops/${shop.id}/review`, getToken, { decision, note }), decision === "approved" ? `${shop.name} is approved and live.` : `${shop.name} was sent back with your note.`, `${shop.name}`);

  const actOnShop = (shop: AdminShop, action: ShopActionName, reason: string) => {
    const leaves = action === "suspend" || action === "reinstate";
    const done = {
      warn: `Warning recorded for ${shop.name}.`,
      hide_listings: `${shop.name}'s listings are hidden.`,
      restore_listings: `${shop.name}'s listings are visible again.`,
      suspend: `${shop.name} is suspended.`,
      reinstate: `${shop.name} is live again.`,
    }[action];
    if (leaves) return decide(setShops, shop, () => adminPost(`admin/shops/${shop.id}/action`, getToken, { action, reason }), done, shop.name);
    // Stays in the tab: shown changed at once, put back if the save fails.
    const changed: AdminShop = {
      ...shop,
      listingsHidden: action === "hide_listings" ? true : action === "restore_listings" ? false : shop.listingsHidden,
      actions: [{ kind: action === "warn" ? "warning" : action === "hide_listings" ? "listings_hidden" : "listings_restored", reason, at: new Date().toISOString() }, ...shop.actions],
    };
    const swap = (next: AdminShop) => setShops((current) => (current.status === "ready" ? { status: "ready", items: current.items.map((item) => (item.id === shop.id ? next : item)) } : current));
    swap(changed);
    say("good", done);
    adminPost(`admin/shops/${shop.id}/action`, getToken, { action, reason }).catch((err: unknown) => {
      swap(shop);
      say("bad", failureText(err, shop.name));
    });
  };

  const reviewBadge = (request: AdminVerification, decision: "approved" | "rejected", note?: string) =>
    decide(
      setBadges,
      request,
      () => adminPost(`admin/verifications/${request.id}/review`, getToken, { decision, note }),
      decision === "approved" ? `${request.shop.name} now has the Verified badge.` : `${request.shop.name}'s badge request was sent back.`,
      `${request.shop.name}'s badge request`,
    );

  const state = tab === "badges" ? badges : shops;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Shops" intro="Approve new shops, check Verified badge documents, and act on shops that break the rules." />
      <Tabs tabs={TABS} current={tab} onChange={changeTab} />
      <FlashBanner key={flash?.id} flash={flash} onDone={() => setFlash(null)} />
      {state.status === "loading" ? (
        <ListSkeleton />
      ) : state.status === "error" ? (
        <LoadFailed what={tab === "badges" ? "The badge requests" : "The shops"} onRetry={reload} />
      ) : tab === "badges" ? (
        badges.status === "ready" && badges.items.length === 0 ? (
          <Empty text="No badge requests waiting." />
        ) : (
          <div className="flex flex-col gap-4">{badges.status === "ready" && badges.items.map((request) => <BadgeCard key={request.id} request={request} onDecide={reviewBadge} />)}</div>
        )
      ) : shops.status === "ready" && shops.items.length === 0 ? (
        <Empty text={{ pending: "No shops waiting for approval.", approved: "No live shops yet.", suspended: "No suspended shops.", rejected: "No rejected shops." }[tab]} />
      ) : (
        <div className="flex flex-col gap-4">{shops.status === "ready" && shops.items.map((shop) => <ShopCard key={shop.id} shop={shop} onReview={reviewShop} onAct={actOnShop} />)}</div>
      )}
    </div>
  );
}

const ACTION_LABELS: Record<AdminShop["actions"][number]["kind"], string> = {
  warning: "Warning",
  listings_hidden: "Listings hidden",
  listings_restored: "Listings restored",
  suspended: "Suspended",
  reinstated: "Reinstated",
};

type Asking = { kind: "reject" } | { kind: "action"; action: ShopActionName } | null;

const ASK: Record<ShopActionName, { label: string; placeholder: string; confirm: string; danger?: boolean }> = {
  warn: { label: "Why this warning? The shop's record keeps it.", placeholder: "e.g. Sold an opened product as new (order NM-…)", confirm: "Record warning", danger: true },
  hide_listings: { label: "Why hide its listings?", placeholder: "e.g. Prices far from the product's real price", confirm: "Hide listings", danger: true },
  restore_listings: { label: "Why show its listings again?", placeholder: "e.g. Prices fixed", confirm: "Show listings" },
  suspend: { label: "Why suspend this shop? The owner is told it is suspended.", placeholder: "e.g. Three warnings in a month", confirm: "Suspend shop", danger: true },
  reinstate: { label: "Why reinstate it?", placeholder: "e.g. Talked with the owner, issue fixed", confirm: "Reinstate" },
};

function ShopCard({
  shop,
  onReview,
  onAct,
}: {
  shop: AdminShop;
  onReview: (shop: AdminShop, decision: "approved" | "rejected", note?: string) => void;
  onAct: (shop: AdminShop, action: ShopActionName, reason: string) => void;
}) {
  const [asking, setAsking] = useState<Asking>(null);
  const bio = shop.bio.fr ?? shop.bio.en ?? shop.bio.ar;
  const warnings = shop.actions.filter((action) => action.kind === "warning").length;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[22px] font-medium text-heading">{shop.name}</h2>
            {shop.verified && <Pill tone="good">Verified</Pill>}
            {shop.listingsHidden && <Pill tone="bad">Listings hidden</Pill>}
            {warnings > 0 && <Pill tone="bad">{warnings === 1 ? "1 warning" : `${warnings} warnings`}</Pill>}
          </div>
          <p className="text-[13px] text-foreground-muted">
            {shop.city ?? "No city"} · {shop.submittedAt ? `sent ${formatWhen(shop.submittedAt)}` : "not sent"}
          </p>
        </div>
      </div>

      {bio && <p className="max-w-[70ch] text-[14px] leading-relaxed text-foreground">{bio}</p>}

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Owner">{shop.owner ? (shop.owner.name ?? shop.owner.email ?? "—") : "—"}{shop.owner?.name && shop.owner.email && <span className="block text-[12.5px] text-foreground-muted">{shop.owner.email}</span>}</Fact>
        <Fact label="Phone">{shop.phone ? formatMoroccanPhone(shop.phone) : "—"}{shop.whatsapp && shop.whatsapp !== shop.phone && <span className="block text-[12.5px] text-foreground-muted">WhatsApp {formatMoroccanPhone(shop.whatsapp)}</span>}</Fact>
        <Fact label="Instagram">{shop.instagram ? <a className="text-mark hover:underline" href={`https://instagram.com/${shop.instagram}`} target="_blank" rel="noreferrer">@{shop.instagram}</a> : "—"}</Fact>
        <Fact label="Activity">{shop.liveOffers} live offers · {shop.orders} orders{shop.rating.count > 0 && shop.rating.avgX100 !== null && <span className="block text-[12.5px] text-foreground-muted">★ {(shop.rating.avgX100 / 100).toFixed(1)} ({shop.rating.count})</span>}</Fact>
      </dl>

      {shop.zones.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold uppercase tracking-[1px] text-foreground-subtle">Delivers to</span>
          <div className="flex flex-wrap gap-1.5">
            {shop.zones.map((zone) => (
              <span key={zone.cityId} className="rounded-full bg-surface-muted px-3 py-1 text-[12.5px] text-foreground">
                {zone.city} · {zone.fee === 0 ? "free" : formatMad(zone.fee)}
                {zone.freeOver ? `, free from ${formatMad(zone.freeOver)}` : ""}
              </span>
            ))}
          </div>
        </div>
      )}

      {shop.status === "rejected" && shop.reviewNote && (
        <p className="rounded-[14px] bg-surface-muted px-4 py-3 text-[13.5px] text-foreground">
          <span className="font-semibold text-heading">Note sent: </span>
          {shop.reviewNote}
        </p>
      )}

      {shop.actions.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-[13.5px] font-semibold text-heading">Record ({shop.actions.length})</summary>
          <ol className="mt-2 flex flex-col gap-1.5">
            {shop.actions.map((action, index) => (
              <li key={index} className="text-[13.5px] text-foreground">
                <span className="font-semibold">{ACTION_LABELS[action.kind]}</span> · {formatWhen(action.at)}: {action.reason}
              </li>
            ))}
          </ol>
        </details>
      )}

      {asking ? (
        asking.kind === "reject" ? (
          <ReasonForm
            label="What should the owner change? They see this note."
            placeholder="e.g. Add the cities you deliver to and a WhatsApp number buyers can reach."
            confirm="Send back"
            danger
            onConfirm={(note) => onReview(shop, "rejected", note)}
            onCancel={() => setAsking(null)}
          />
        ) : (
          <ReasonForm {...ASK[asking.action]} onConfirm={(reason) => onAct(shop, asking.action, reason)} onCancel={() => setAsking(null)} />
        )
      ) : (
        <div className="flex flex-wrap gap-2">
          {shop.status === "pending" && (
            <>
              <Button kind="primary" onClick={() => onReview(shop, "approved")}>
                Approve
              </Button>
              <Button kind="danger" onClick={() => setAsking({ kind: "reject" })}>
                Send back
              </Button>
            </>
          )}
          {shop.status === "approved" && (
            <>
              <Button onClick={() => setAsking({ kind: "action", action: "warn" })}>Record a warning</Button>
              <Button onClick={() => setAsking({ kind: "action", action: shop.listingsHidden ? "restore_listings" : "hide_listings" })}>{shop.listingsHidden ? "Show listings" : "Hide listings"}</Button>
              <Button kind="danger" onClick={() => setAsking({ kind: "action", action: "suspend" })}>
                Suspend
              </Button>
            </>
          )}
          {shop.status === "suspended" && (
            <>
              <Button kind="primary" onClick={() => setAsking({ kind: "action", action: "reinstate" })}>
                Reinstate
              </Button>
              <Button onClick={() => setAsking({ kind: "action", action: "warn" })}>Record a warning</Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

const DOCUMENT_LABELS: Record<AdminVerification["documents"][number]["kind"], string> = {
  ice: "ICE",
  rc: "Trade register (RC)",
  auto_entrepreneur: "Auto-entrepreneur card",
  id: "Owner's ID",
};

function BadgeCard({ request, onDecide }: { request: AdminVerification; onDecide: (request: AdminVerification, decision: "approved" | "rejected", note?: string) => void }) {
  const [refusing, setRefusing] = useState(false);
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[22px] font-medium text-heading">{request.shop.name}</h2>
            {request.shop.status !== "approved" && <Pill>{request.shop.status === "pending" ? "Shop not approved yet" : request.shop.status}</Pill>}
          </div>
          <p className="text-[13px] text-foreground-muted">Sent {formatWhen(request.submittedAt)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {request.documents.map((document) => (
          <figure key={document.kind} className="flex flex-col gap-2">
            {/* Private files behind short-lived signed links: opened as they are, not through the site's image loader. */}
            <a href={document.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-[16px] border border-line bg-surface-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={document.url} alt={DOCUMENT_LABELS[document.kind]} className="aspect-[3/2] w-full object-contain" referrerPolicy="no-referrer" />
            </a>
            <figcaption className="text-[13.5px] text-foreground">
              <span className="font-semibold text-heading">{DOCUMENT_LABELS[document.kind]}</span>
              {document.number && <span className="ms-2 font-mono text-[13px]">{document.number}</span>}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="text-[12.5px] text-foreground-subtle">Check that the number on the document matches, that it is the shop&apos;s business, and that the ID&apos;s name matches the owner. Links expire after a few minutes: reload to open them again.</p>

      {refusing ? (
        <ReasonForm
          label="What's wrong? The owner sees this note and can send again."
          placeholder="e.g. The ICE number on the photo isn't readable. Send a sharper photo of the whole document."
          confirm="Refuse"
          danger
          onConfirm={(note) => onDecide(request, "rejected", note)}
          onCancel={() => setRefusing(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button kind="primary" onClick={() => onDecide(request, "approved")}>
            Give the badge
          </Button>
          <Button kind="danger" onClick={() => setRefusing(true)}>
            Refuse
          </Button>
        </div>
      )}
    </Card>
  );
}
