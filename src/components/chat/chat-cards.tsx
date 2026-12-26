import { type Href, router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { openBrowserAsync } from "expo-web-browser";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, useWindowDimensions, View } from "react-native";

import { Image } from "@/components/app-image";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { OrderStatusPill } from "@/components/market/order-status";
import { PhotoViewer } from "@/components/market/photo-gallery";
import { alerts } from "@/lib/alerts";
import { imageKitUrl } from "@/lib/imagekit";
import { productHref } from "@/lib/marketplace/catalog";
import { orderHref } from "@/lib/marketplace/orders";
import { openQuickAddFrom } from "@/lib/marketplace/quick-add";
import { shopOrderHref } from "@/lib/marketplace/shop-orders";
import { remoteImages } from "@/lib/remote-images";
import { useStartSimulation } from "@/lib/start-simulation";
import { type ChatAnswer, type ChatOrder, type ChatProduct, type ChatSide, type ChatWish, formatMad } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { useAnswerWords, useConcernWord, useMarketLocale } from "./chat-words";

// What a message brings besides words (PLAN.md 7.12): each a small, live piece of the shop, so buying,
// trying on and following an order all start in the conversation.

/** Cards share one width, so a run of them reads as a column. */
export function useCardWidth() {
  return Math.min(284, Math.round(useWindowDimensions().width * 0.74));
}

export function Price({ price, compareAt }: { price: number; compareAt: number | null }) {
  const locale = useMarketLocale();
  return (
    <View className="flex-row flex-wrap items-baseline gap-x-2">
      <Text maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[17px] leading-[23px] text-heading">
        {formatMad(price, locale)}
      </Text>
      {compareAt ? (
        <Text maxFontSizeMultiplier={1.1} className="text-left font-sans text-[13px] text-foreground-muted line-through">
          {formatMad(compareAt, locale)}
        </Text>
      ) : null}
    </View>
  );
}

/** `strong`: the card's one main action. Words only (rule 5). */
function CardButton({ label, strong = false, onPress }: { label: string; strong?: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {({ pressed }) => (
        <View className={`h-11 items-center justify-center rounded-full px-4 ${strong ? "" : GLASS_LITE}`} style={{ opacity: pressed && !strong ? 0.6 : 1, ...(strong && { backgroundColor: pressed ? colors.brandDeep : colors.brand }) }}>
          <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} className={`text-center font-sans-semibold text-[15px] ${strong ? "text-on-brand" : "text-heading"}`}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** A product as the shop sells it now: its price and stock follow the shop. A buyer adds it, or tries it on, from here. */
export function ProductCard({ product, side, shop }: { product: ChatProduct; side: ChatSide; shop: string }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const width = useCardWidth();
  const tryOn = useStartSimulation();
  const { offer } = product;
  const buyable = side === "buyer" && !!offer?.inStock;
  return (
    <GlassSurface radius={20} className="overflow-hidden" style={{ width }}>
      <Pressable accessibilityRole="link" accessibilityLabel={product.name} onPress={() => router.push(productHref(product.slug))} className="active:opacity-80">
        <View className="items-center justify-center" style={{ height: width * 0.62, backgroundColor: colors.stage }}>
          {product.imagePath ? (
            <Image source={{ uri: imageKitUrl(product.imagePath, { width }) }} style={{ width, height: width * 0.62 }} contentFit="contain" accessible={false} />
          ) : (
            <SymbolView name={categoryIcon(product.icon)} size={44} weight="light" tintColor={colors.mark} />
          )}
        </View>
        <View className="gap-1 px-4 pt-3">
          <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px] leading-[20px] text-foreground">
            {product.name}
          </Text>
          {offer ? <Price price={offer.price} compareAt={offer.compareAt} /> : null}
          {offer !== undefined && (
            <View className="flex-row items-center gap-1.5">
              <View className={`h-[7px] w-[7px] rounded-full ${offer?.inStock ? "bg-success" : "bg-foreground-muted"}`} />
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
                {t(!offer ? "market.chat.product.gone" : offer.inStock ? "market.chat.product.inStock" : "market.chat.product.out")}
              </Text>
            </View>
          )}
        </View>
      </Pressable>
      <View className="gap-2 p-3 pt-3">
        {buyable && <CardButton strong label={t("market.chat.product.add")} onPress={() => openQuickAddFrom(product.slug, shop)} />}
        {side === "buyer" && product.simulatable && <CardButton label={t("market.chat.product.tryOn")} onPress={() => tryOn(product.slug)} />}
      </View>
    </GlassSurface>
  );
}

/** One face, day 0 on the start side and day 90 on the end side: an example, and said to be one. */
function FaceSplit({ width, height }: { width: number; height: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const screen = useWindowDimensions();
  const day = (end: boolean) => (
    <View className="flex-1 overflow-hidden">
      <Image
        source={{ uri: end ? remoteImages.welcomeFaceDay90(screen) : remoteImages.welcomeFaceDay0(screen) }}
        // The whole face's width, so the two halves meet in the middle.
        style={[{ position: "absolute", top: -width * 0.1, width, height: width * 1.2 }, end ? { end: 0 } : { start: 0 }]}
        contentFit="cover"
        accessible={false}
      />
      <View className={`absolute bottom-2.5 rounded-full px-2.5 py-1 ${end ? "end-2.5" : "start-2.5"}`} style={{ backgroundColor: colors.marketCard }}>
        <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[12px] text-heading">
          {t(end ? "welcome.day90" : "welcome.day0")}
        </Text>
      </View>
    </View>
  );
  return (
    <View className="flex-row" style={{ width, height, backgroundColor: colors.stage }}>
      {day(false)}
      <View style={{ width: 2, backgroundColor: colors.marketCard }} />
      {day(true)}
      <View className="absolute end-0 start-0 top-2.5 items-center">
        <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: colors.marketBadge }}>
          <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-medium text-[11px] text-heading">
            {t("market.chat.invite.example")}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** The shop suggests seeing the product on one's own face before buying it. */
export function InviteCard({ product, side, shop, shopName }: { product: ChatProduct; side: ChatSide; shop: string; shopName: string }) {
  const { t } = useTranslation();
  const width = useCardWidth();
  const tryOn = useStartSimulation();
  const buyer = side === "buyer";
  return (
    <GlassSurface radius={20} className="overflow-hidden" style={{ width }}>
      <FaceSplit width={width} height={Math.round(width * 0.78)} />
      <View className="gap-1.5 px-4 pt-3.5">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] leading-[22px] text-heading">
          {t("market.chat.invite.title")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
          {buyer ? t("market.chat.invite.body", { shop: shopName, product: product.name }) : t("market.chat.invite.sent", { product: product.name })}
        </Text>
        {product.offer ? <Price price={product.offer.price} compareAt={product.offer.compareAt} /> : null}
      </View>
      <View className="gap-2 p-3 pt-3">
        {buyer && product.simulatable && <CardButton strong label={t("market.chat.invite.action")} onPress={() => tryOn(product.slug)} />}
        {buyer && product.offer?.inStock && <CardButton label={t("market.chat.product.add")} onPress={() => openQuickAddFrom(product.slug, shop)} />}
        {buyer && (
          <Text maxFontSizeMultiplier={1.2} className="px-1 text-center font-sans text-[12px] leading-[17px] text-foreground-muted">
            {t("market.chat.invite.privacy")}
          </Text>
        )}
      </View>
    </GlassSurface>
  );
}

function RowCard({ icon, children, onPress, label }: { icon: SymbolViewProps["name"]; children: ReactNode; onPress?: () => void; label?: string }) {
  const colors = useThemeColors();
  const width = useCardWidth();
  return (
    <GlassSurface radius={20} style={{ width }}>
      <Pressable accessibilityRole={onPress ? "link" : undefined} accessibilityLabel={label} disabled={!onPress} onPress={onPress} className="flex-row items-start gap-3 p-3.5 active:opacity-60">
        <View className="h-10 w-10 items-center justify-center rounded-2xl" style={{ backgroundColor: colors.marketBadge }}>
          <SymbolView name={icon} size={18} tintColor={colors.mark} />
        </View>
        <View className="flex-1 gap-1">{children}</View>
      </Pressable>
    </GlassSurface>
  );
}
const TITLE = "text-left font-sans-semibold text-[15px] leading-[20px] text-heading";
const LINE = "text-left font-sans text-[14px] leading-[20px] text-foreground";

/** The order itself, with where it is now. */
export function OrderCard({ order, side }: { order: ChatOrder; side: ChatSide }) {
  const { t } = useTranslation();
  const locale = useMarketLocale();
  const name = t("market.chat.order", { number: order.number });
  return (
    <RowCard icon={{ ios: "shippingbox", android: "package_2" }} label={name} onPress={() => router.push((side === "buyer" ? orderHref(order.number) : shopOrderHref(order.number)) as Href)}>
      <Text maxFontSizeMultiplier={1.2} className={TITLE}>
        {name}
      </Text>
      {order.total !== undefined && (
        <Text maxFontSizeMultiplier={1.2} className={LINE}>
          {formatMad(order.total, locale)}
        </Text>
      )}
      {order.status && (
        <View className="pt-1">
          <OrderStatusPill status={order.status} />
        </View>
      )}
    </RowCard>
  );
}

const ANSWER_ICONS: Record<ChatAnswer["to"], SymbolViewProps["name"]> = {
  available: { ios: "checkmark.seal", android: "verified" },
  deliveryTime: { ios: "truck.box", android: "local_shipping" },
  returns: { ios: "arrow.uturn.backward", android: "undo" },
  whereOrder: { ios: "shippingbox", android: "package_2" },
};

/** An answer read from the shop's own stock, delivery and orders, in the reader's language. */
export function AnswerCard({ answer }: { answer: ChatAnswer }) {
  const { t } = useTranslation();
  const { title, body } = useAnswerWords()(answer);
  return (
    <RowCard icon={ANSWER_ICONS[answer.to]}>
      <Text maxFontSizeMultiplier={1.2} className={TITLE}>
        {title}
      </Text>
      {body ? (
        <Text maxFontSizeMultiplier={1.3} className={LINE}>
          {body}
        </Text>
      ) : null}
      <View className="flex-row items-center gap-1.5 pt-0.5">
        <View className="h-[6px] w-[6px] rounded-full bg-success" />
        <Text maxFontSizeMultiplier={1.2} className="shrink text-left font-sans text-[12px] text-foreground-muted">
          {t("market.chat.answer.live")}
        </Text>
      </View>
    </RowCard>
  );
}

/** What the buyer is looking for; the shop answers it with a product in one tap. */
export function WishCard({ wish, onSuggest }: { wish: ChatWish; onSuggest?: () => void }) {
  const { t } = useTranslation();
  const width = useCardWidth();
  const locale = useMarketLocale();
  const concern = useConcernWord();
  return (
    <GlassSurface radius={20} className="gap-2.5 p-3.5" style={{ width }}>
      <Text maxFontSizeMultiplier={1.2} className={TITLE}>
        {t("market.chat.wish.card")}
      </Text>
      <View className="flex-row flex-wrap gap-1.5">
        {[...wish.concerns.map(concern), wish.budget === null ? t("market.chat.wish.anyBudget") : t("market.chat.wish.upTo", { amount: formatMad(wish.budget, locale) })].map((word) => (
          <View key={word} className="rounded-full bg-highlight px-3 py-1.5">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-heading">
              {word}
            </Text>
          </View>
        ))}
      </View>
      {onSuggest && <CardButton strong label={t("market.chat.wish.suggest")} onPress={onSuggest} />}
    </GlassSurface>
  );
}

/** A photo, in its own shape; a tap opens it full screen, where it zooms. */
export function PhotoCard({ id, url, full, width, height, sending }: { id: string; url: string | null; full: string | null; width: number; height: number; sending: boolean }) {
  const { t } = useTranslation();
  const card = useCardWidth();
  const [open, setOpen] = useState(false);
  const shape = { width: card, height: Math.round(Math.min(card * 1.3, Math.max(card * 0.55, (card * height) / width))) };
  if (!url) return <Gone />;
  return (
    <>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={t("market.chat.openPhoto")} onPress={() => setOpen(true)} className="overflow-hidden rounded-[20px] bg-surface-muted active:opacity-80">
        {/* Its address is signed again at each read: the photo itself is the same. */}
        <Image source={{ uri: url, cacheKey: url.startsWith("http") ? `chat-${id}` : undefined }} style={[shape, { opacity: sending ? 0.6 : 1 }]} contentFit="cover" />
      </Pressable>
      {open && <PhotoViewer photos={[full ?? url]} start={0} onClose={() => setOpen(false)} />}
    </>
  );
}

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export function FileCard({ url, name, bytes }: { url: string | null; name: string; bytes: number }) {
  const { t } = useTranslation();
  if (!url) return <Gone />;
  const open = () => void openBrowserAsync(url).catch(() => alerts.error({ title: t("market.chat.fileGone") }));
  return (
    <RowCard icon={{ ios: "doc.text", android: "description" }} label={t("market.chat.openFile", { name })} onPress={url.startsWith("http") ? open : undefined}>
      <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className={TITLE}>
        {name}
      </Text>
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted" style={{ writingDirection: "ltr" }}>
        {bytes > 0 ? `PDF · ${size(bytes)}` : "PDF"}
      </Text>
    </RowCard>
  );
}

function Gone() {
  const { t } = useTranslation();
  return (
    <GlassSurface radius={20} className="px-4 py-2.5">
      <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[15px] text-foreground-muted">
        {t("market.chat.fileGone")}
      </Text>
    </GlassSurface>
  );
}
