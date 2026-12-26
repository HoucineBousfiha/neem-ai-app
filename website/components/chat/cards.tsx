"use client";

import { type ChatAnswer, type ChatOrder, type ChatProduct, type ChatWish, formatMad } from "@neem/marketplace";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { BoxIcon, CheckIcon, CloseIcon, FileIcon, ReturnIcon, TruckIcon } from "@/components/icons";
import { PRIMARY, ProductImage, SECONDARY } from "@/components/market/parts";
import { photoLost, photoShown } from "@/lib/chat/store";
import { images } from "@/lib/imagekit";
import { isolate } from "@/lib/market/t";

import { useAnswerWords, useChatKit } from "./kit";

// What a message brings besides words (PLAN.md 7.12): each a small, live piece of the shop, so buying,
// trying on and following an order all start in the conversation. The same cards as the app's.

/** Cards share one width, so a run of them reads as a column. */
const BOX = "w-[284px] max-w-full overflow-hidden rounded-[20px] border border-line bg-surface text-start";
const STRONG = `${PRIMARY} w-full !min-h-11 px-4`;
const QUIET = `${SECONDARY} w-full px-4`;

export function Price({ price, compareAt }: { price: number; compareAt: number | null }) {
  const { locale } = useChatKit();
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className="text-[17px] font-semibold text-heading">{formatMad(price, locale)}</span>
      {compareAt ? <s className="text-[13px] text-foreground-muted">{formatMad(compareAt, locale)}</s> : null}
    </span>
  );
}

/** A product as the shop sells it now: its price and stock follow the shop. */
export function ProductCard({ product, shop }: { product: ChatProduct; shop: string }) {
  const { t, side, href, buy, tryOn } = useChatKit();
  const { offer } = product;
  const buyer = side === "buyer";
  const buyable = buyer && !!offer?.inStock;
  const tryable = buyer && product.simulatable;
  return (
    <div className={BOX}>
      <Link href={href(`/products/${product.slug}`)} target={buyer ? undefined : "_blank"} className="group block outline-offset-[-3px]">
        <span className="block h-[176px]">
          <ProductImage path={product.imagePath} icon={product.icon} sizes="284px" contain />
        </span>
        <span className="block space-y-1 px-4 pt-3">
          <span dir="auto" className="line-clamp-2 text-[15px] leading-snug font-medium text-foreground underline-offset-2 group-hover:underline rtl:text-right">
            {product.name}
          </span>
          {offer && <Price price={offer.price} compareAt={offer.compareAt} />}
          {offer !== undefined && (
            <span className="flex items-center gap-1.5 text-[13px] text-foreground-muted">
              <span className={`size-[7px] rounded-full ${offer?.inStock ? "bg-[var(--neem-alert-success)]" : "bg-foreground-muted"}`} />
              {t(!offer ? "market.chat.product.gone" : offer.inStock ? "market.chat.product.inStock" : "market.chat.product.out")}
            </span>
          )}
        </span>
      </Link>
      <div className="space-y-2 p-3 empty:p-1.5">
        {buyable && (
          <button type="button" onClick={() => buy?.(product, shop)} className={STRONG}>
            {t("market.chat.product.add")}
          </button>
        )}
        {tryable && (
          <button type="button" onClick={() => tryOn?.(product)} className={QUIET}>
            {t("market.chat.product.tryOn")}
          </button>
        )}
      </div>
    </div>
  );
}

/** One face, day 0 on the start side and day 90 on the end side: an example, and said to be one. */
function FaceSplit() {
  const { t, web } = useChatKit();
  const tagged = "absolute bottom-2.5 rounded-full bg-surface px-2.5 py-1 text-[12px] font-semibold text-heading";
  return (
    <div className="relative h-[222px] bg-[var(--neem-stage)]">
      <Image src={images.faceDay90} alt="" fill sizes="284px" className="object-cover object-[50%_35%]" />
      <span className="absolute inset-0 [clip-path:inset(0_50%_0_0)] rtl:[clip-path:inset(0_0_0_50%)]">
        <Image src={images.faceDay0} alt="" fill sizes="284px" className="object-cover object-[50%_35%]" />
      </span>
      <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-surface" />
      <span className={`${tagged} start-2.5`}>{web("day0")}</span>
      <span className={`${tagged} end-2.5`}>{web("day90")}</span>
      <span className="absolute inset-x-0 top-2.5 flex justify-center">
        <span className="rounded-full bg-surface px-2.5 py-1 text-[11.5px] font-medium text-heading">{t("market.chat.invite.example")}</span>
      </span>
    </div>
  );
}

/** The shop suggests seeing the product on one's own face before buying it. */
export function InviteCard({ product, shop, shopName }: { product: ChatProduct; shop: string; shopName: string }) {
  const { t, side, buy, tryOn } = useChatKit();
  const buyer = side === "buyer";
  return (
    <div className={BOX}>
      <FaceSplit />
      <div className="space-y-1.5 px-4 pt-3.5">
        <p className="text-[17px] leading-snug font-semibold text-heading">{t("market.chat.invite.title")}</p>
        <p className="text-[14px] leading-normal text-foreground-muted">{buyer ? t("market.chat.invite.body", { shop: shopName, product: product.name }) : t("market.chat.invite.sent", { product: product.name })}</p>
        {product.offer && <Price price={product.offer.price} compareAt={product.offer.compareAt} />}
      </div>
      <div className="space-y-2 p-3 empty:p-1.5">
        {buyer && product.simulatable && (
          <button type="button" onClick={() => tryOn?.(product)} className={STRONG}>
            {t("market.chat.invite.action")}
          </button>
        )}
        {buyer && product.offer?.inStock && (
          <button type="button" onClick={() => buy?.(product, shop)} className={QUIET}>
            {t("market.chat.product.add")}
          </button>
        )}
        {buyer && <p className="px-1 text-center text-[12px] leading-snug text-foreground-muted">{t("market.chat.invite.privacy")}</p>}
      </div>
    </div>
  );
}

type Glyph = typeof BoxIcon;
function RowBody({ Icon, children }: { Icon: Glyph; children: React.ReactNode }) {
  return (
    <span className="flex items-start gap-3 p-3.5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-highlight text-mark">
        <Icon size={19} />
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">{children}</span>
    </span>
  );
}
const ROW_TITLE = "block text-[15px] leading-snug font-semibold text-heading";
const ROW_LINE = "block text-[14px] leading-snug text-foreground";

/** The order itself, with where it is now. */
export function OrderCard({ order }: { order: ChatOrder }) {
  const { t, side, href, locale } = useChatKit();
  return (
    <Link href={href(side === "buyer" ? `/orders/${order.number}` : `/seller/orders?order=${order.number}`)} className={`${BOX} block hover:border-mark`}>
      <RowBody Icon={BoxIcon}>
        <span className={ROW_TITLE}>{t("market.chat.order", { number: order.number })}</span>
        {order.total !== undefined && <span className={ROW_LINE}>{formatMad(order.total, locale)}</span>}
        {order.status && <OrderPill status={order.status} />}
      </RowBody>
    </Link>
  );
}
export function OrderPill({ status }: { status: NonNullable<ChatOrder["status"]> }) {
  const { t } = useChatKit();
  return <span className="mt-1 inline-flex rounded-full bg-highlight px-2.5 py-0.5 text-[12.5px] font-semibold text-heading">{t(`market.orders.status.${status}`)}</span>;
}

const ANSWER_ICONS: Record<ChatAnswer["to"], Glyph> = { available: CheckIcon, deliveryTime: TruckIcon, returns: ReturnIcon, whereOrder: BoxIcon };

/** An answer read from the shop's own stock, delivery and orders, in the reader's language. */
export function AnswerCard({ answer }: { answer: ChatAnswer }) {
  const { t } = useChatKit();
  const { title, body } = useAnswerWords()(answer);
  return (
    <div className={BOX}>
      <RowBody Icon={ANSWER_ICONS[answer.to]}>
        <span className={ROW_TITLE}>{title}</span>
        {body && <span className={ROW_LINE}>{body}</span>}
        <span className="flex items-center gap-1.5 pt-0.5 text-[12px] text-foreground-muted">
          <span className="size-1.5 rounded-full bg-[var(--neem-alert-success)]" />
          {t("market.chat.answer.live")}
        </span>
      </RowBody>
    </div>
  );
}

/** What the buyer is looking for; the shop answers it with a product. */
export function WishCard({ wish, onSuggest }: { wish: ChatWish; onSuggest?: () => void }) {
  const { t, concern, locale } = useChatKit();
  const words = [...wish.concerns.map(concern), wish.budget === null ? t("market.chat.wish.anyBudget") : t("market.chat.wish.upTo", { amount: formatMad(wish.budget, locale) })];
  return (
    <div className={`${BOX} space-y-2.5 p-3.5`}>
      <p className={ROW_TITLE}>{t("market.chat.wish.card")}</p>
      <ul className="flex flex-wrap gap-1.5">
        {words.map((word) => (
          <li key={word} className="rounded-full bg-highlight px-3 py-1.5 text-[13px] font-medium text-heading">
            {word}
          </li>
        ))}
      </ul>
      {onSuggest && (
        <button type="button" onClick={onSuggest} className={STRONG}>
          {t("market.chat.wish.suggest")}
        </button>
      )}
    </div>
  );
}

/** A photo, in its own shape; a press opens it over the whole page. */
export function PhotoCard({ id, url, full, width, height, sending }: { id: string; url: string | null; full: string | null; width: number; height: number; sending: boolean }) {
  const { t } = useChatKit();
  const [open, setOpen] = useState(false);
  const [src, setSrc] = useState(() => photoShown(id, url));
  if (!url || !src) return <Gone />;
  return (
    <>
      <button type="button" aria-label={t("market.chat.openPhoto")} onClick={() => setOpen(true)} className="block w-[284px] max-w-full cursor-zoom-in overflow-hidden rounded-[20px] bg-surface-muted" style={{ aspectRatio: Math.min(1.8, Math.max(0.77, width / height)) }}>
        {/* Private photos come signed: read as they are. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          onError={() => {
            photoLost(id);
            if (src !== url) setSrc(url);
          }}
          className={`size-full object-cover ${sending ? "opacity-60" : ""}`}
        />
      </button>
      {open && <PhotoOver src={src.startsWith("blob:") ? src : (full ?? src)} onClose={() => setOpen(false)} />}
    </>
  );
}

function PhotoOver({ src, onClose }: { src: string; onClose: () => void }) {
  const { t } = useChatKit();
  return (
    <dialog ref={(dialog) => void (dialog && !dialog.open && dialog.showModal())} aria-label={t("market.chat.photo")} onClose={onClose} onClick={onClose} className="m-0 size-full max-h-none max-w-none bg-[rgb(3_14_8/0.94)] p-4 sm:p-10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="size-full object-contain" />
      <button type="button" aria-label={t("market.chat.closeAdd")} onClick={onClose} className="absolute end-4 top-4 flex size-11 items-center justify-center rounded-full bg-[rgb(255_255_255/0.16)] text-white hover:bg-[rgb(255_255_255/0.28)]">
        <CloseIcon size={20} />
      </button>
    </dialog>
  );
}

const sizeOf = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export function FileCard({ url, name, bytes }: { url: string | null; name: string; bytes: number }) {
  const { t } = useChatKit();
  if (!url) return <Gone />;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={t("market.chat.openFile", { name })} className={`${BOX} block hover:border-mark`}>
      <RowBody Icon={FileIcon}>
        <span className={`${ROW_TITLE} line-clamp-2 break-words`}>{isolate(name)}</span>
        <span className="block text-[13px] text-foreground-muted">
          <bdi>{bytes > 0 ? `PDF · ${sizeOf(bytes)}` : "PDF"}</bdi>
        </span>
      </RowBody>
    </a>
  );
}

const Gone = () => <p className="rounded-[20px] border border-line bg-surface px-4 py-2.5 text-[15px] text-foreground-muted">{useChatKit().t("market.chat.fileGone")}</p>;
