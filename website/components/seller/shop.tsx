"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { CARD, PRIMARY, SECONDARY } from "@/components/market/parts";
import { ApiError } from "@/lib/seller/api";
import { pickLocalized } from "@/neem/shared/marketplace/localized";
import { formatMad } from "@/neem/shared/marketplace/money";
import { formatMoroccanPhone } from "@/neem/shared/marketplace/phone";
import type { ShopFormField } from "@/neem/shared/marketplace/shop-form";

import { Badge } from "./badge";
import { DANGER, Question, Switch, useLeave } from "./fields";
import { PageHeader } from "./parts";
import { sendTwice, useSeller, useShopData } from "./seller-context";
import { ContactFields, DeliveryFields, IdentityFields, useShopFields } from "./shop-form";
import { ShopStatus } from "./shop-status";
import { Team } from "./team";

/** The shop itself (PLAN.md 7.6): where it stands, what buyers see, where it delivers, its badge and its team. */
export function SellerShop() {
  const { t, w, href } = useSeller();
  const { shop } = useShopData();
  const [editing, setEditing] = useState(false);
  if (!shop) return null;
  if (editing) return <EditShop onDone={() => setEditing(false)} />;
  const owner = shop.role === "owner";
  const canEdit = owner && shop.status !== "suspended";
  return (
    <div>
      <PageHeader title={t("market.myShop.title")} intro={w.shopIntro}>
        {canEdit && (
          <button type="button" onClick={() => setEditing(true)} className={PRIMARY}>
            {t(shop.status === "rejected" ? "market.myShop.editAndResend" : "market.myShop.edit")}
          </button>
        )}
      </PageHeader>
      <ShopStatus className="mt-6">
        {shop.status === "approved" && shop.slug && (
          <Link href={href(`/shops/${shop.slug}`)} className={SECONDARY}>
            {t("market.myShop.viewPage")}
          </Link>
        )}
      </ShopStatus>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <Details />
          <Delivery />
        </div>
        <div className="space-y-6">
          {owner ? (
            <>
              <Block title={w.badge}>
                <Badge />
              </Block>
              <Block title={t("market.team.title")}>
                <Team />
              </Block>
            </>
          ) : (
            <Block title={t("market.team.title")}>
              <Staff />
            </Block>
          )}
          <DailyEmail />
        </div>
      </div>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`${CARD} p-5 sm:p-6`}>
      <h2 className="mb-4 text-[19px] font-semibold text-heading">{title}</h2>
      {children}
    </section>
  );
}

function Details() {
  const { t, w, locale, cityName } = useSeller();
  const { shop } = useShopData();
  if (!shop) return null;
  const bio = pickLocalized(shop.bio, locale);
  const facts: [string, React.ReactNode][] = [
    [t("market.myShop.name"), <bdi key="name">{shop.name}</bdi>],
    [t("market.myShop.city"), cityName(shop.cityId)],
    [t("market.myShop.phone"), shop.phone && <span key="phone" dir="ltr">{formatMoroccanPhone(shop.phone)}</span>],
    [t("market.myShop.whatsapp"), shop.whatsapp && <span key="whatsapp" dir="ltr">{formatMoroccanPhone(shop.whatsapp)}</span>],
    [t("market.myShop.instagram"), shop.instagram && <span key="instagram" dir="ltr">@{shop.instagram}</span>],
  ];
  return (
    <Block title={w.details}>
      <dl className="divide-y divide-line">
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0">
              <dt className="shrink-0 text-[14.5px] text-foreground-muted">{label}</dt>
              <dd className="min-w-0 text-end text-[15px] font-medium break-words text-heading tabular-nums">{value}</dd>
            </div>
          ))}
      </dl>
      {bio && (
        <p dir="auto" className="border-t border-line pt-4 text-[15px] leading-relaxed whitespace-pre-line text-foreground rtl:text-right">
          {bio}
        </p>
      )}
    </Block>
  );
}

function Delivery() {
  const { t, w, locale, cityName } = useSeller();
  const { shop } = useShopData();
  if (!shop) return null;
  return (
    <Block title={t("market.myShop.sectionDelivery")}>
      <ul className="divide-y divide-line">
        {shop.zones.map((zone) => {
          const fee = zone.fee === 0 ? t("market.myShop.deliveryFree") : zone.freeOver !== null ? t("market.myShop.deliveryFreeOver", { fee: formatMad(zone.fee, locale), over: formatMad(zone.freeOver, locale) }) : formatMad(zone.fee, locale);
          return (
            <li key={zone.cityId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5 first:pt-0 last:pb-0">
              <span className="text-[15px] font-medium text-heading">{cityName(zone.cityId)}</span>
              <span className="text-[14.5px] text-foreground-muted tabular-nums">
                {fee}
                {zone.etaDays !== null && ` · ${t("web.daysShort", { count: zone.etaDays })}`}
              </span>
            </li>
          );
        })}
      </ul>
      {shop.zones.length === 0 && <p className="text-[15px] text-foreground-muted">{w.noDelivery}</p>}
    </Block>
  );
}

/** The morning email about what waits for the shop: each member turns their own on or off. */
function DailyEmail() {
  const { t } = useSeller();
  const { shop, setDailyEmail } = useShopData();
  const card = useRef<HTMLElement>(null);
  // The email's "Turn this email off" opens this page here.
  useEffect(() => {
    if (window.location.hash === "#daily-email") card.current?.scrollIntoView({ block: "center" });
  }, []);
  if (!shop || shop.dailyEmail === null || shop.status !== "approved") return null;
  return (
    <section ref={card} id="daily-email" className={`${CARD} p-5 sm:p-6`}>
      <Switch checked={shop.dailyEmail} onChange={setDailyEmail} label={t("market.myShop.dailyEmail")} hint={t("market.myShop.dailyEmailHint")} />
    </section>
  );
}

/** What staff see in place of the team: the shop's details aren't theirs to change, but they can leave. */
function Staff() {
  const { t, say, href } = useSeller();
  const { api, shop, setShop, userId } = useShopData();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  if (!shop) return null;
  const leave = () => {
    router.replace(href("/seller"));
    setShop(null);
    say({ id: "leave", tone: "good", title: t("alerts.leftShop", { shop: shop.name }) });
    sendTwice(() => api(`my-shop/team/members/${encodeURIComponent(userId)}`, { method: "DELETE" })).catch((err: unknown) => {
      setShop(shop);
      say({ id: "leave", tone: "bad", title: t("alerts.leaveFailed"), body: t(err instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody") });
    });
  };
  return (
    <>
      <p className="text-[15px] text-foreground-muted">{t("market.myShop.staffNote")}</p>
      <button type="button" onClick={() => setAsking(true)} className={`${DANGER} mt-4`}>
        {t("market.team.leave")}
      </button>
      <Question open={asking} title={t("market.team.leaveTitle", { shop: shop.name })} body={t("market.team.leaveBody")} confirm={t("market.team.leaveConfirm")} onConfirm={leave} onClose={() => setAsking(false)} />
    </>
  );
}

const PARTS: { id: string; title: string; fields: ShopFormField[]; Fields: typeof IdentityFields }[] = [
  { id: "shop", title: "market.myShop.sectionShop", fields: ["name", "city", "bio"], Fields: IdentityFields },
  { id: "contact", title: "market.myShop.sectionContact", fields: ["phone", "whatsapp", "instagram"], Fields: ContactFields },
  { id: "delivery", title: "market.myShop.sectionDelivery", fields: ["zones"], Fields: DeliveryFields },
];

/** Everything about the shop on one page, with Save always in view. */
function EditShop({ onDone }: { onDone: () => void }) {
  const { t, w } = useSeller();
  const { shop, saveShop } = useShopData();
  const form = useShopFields(shop);
  const [tried, setTried] = useState(false);
  const { tryLeave, question } = useLeave(form.dirty, onDone);
  const resend = shop?.status === "rejected";
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (form.clean) {
          saveShop(form.clean);
          onDone();
          window.scrollTo(0, 0);
        } else {
          const first = PARTS.find((part) => part.fields.some((field) => form.problems[field]));
          if (first) document.getElementById(`edit-${first.id}`)?.scrollIntoView({ block: "start" });
        }
      }}>
      <PageHeader title={t("market.myShop.editTitle")} intro={t("market.myShop.editSubtitle")} />
      <div className="mt-6 max-w-[760px] space-y-6">
        {PARTS.map(({ id, title, Fields }) => (
          <section key={id} id={`edit-${id}`} className={`${CARD} scroll-mt-4 p-5 sm:p-6`}>
            <h2 className="mb-5 text-[19px] font-semibold text-heading">{t(title)}</h2>
            <Fields form={form} show={tried} />
          </section>
        ))}
        <div className="sticky bottom-[calc(59px+env(safe-area-inset-bottom)+12px)] z-20 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-line bg-surface p-3 shadow-[0_8px_24px_rgb(0_0_0/0.1)] md:bottom-4">
          {tried && !form.clean && (
            <p role="alert" className="me-auto px-2 text-[13.5px] font-medium text-danger">
              {t("market.myShop.fixFields")}
            </p>
          )}
          <button type="button" onClick={tryLeave} className={SECONDARY}>
            {w.cancel}
          </button>
          <button type="submit" className={PRIMARY}>
            {t(resend ? "market.myShop.send" : "market.myShop.save")}
          </button>
        </div>
      </div>
      {question}
    </form>
  );
}
