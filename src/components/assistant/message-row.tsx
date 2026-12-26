import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";

import { TextLink } from "@/components/auth/form-bits";
import { GLASS_LITE } from "@/components/glass/glass-surface";
import { ProductThumb as ListingThumb } from "@/components/market/listing-parts";
import { CARD_GAP, ProductCard as ListingCard } from "@/components/market/product-card";
import { ProductThumb } from "@/components/routine/product-thumb";
import { categoryName } from "@/components/routine/routine-text";
import { PulseDots } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { openAiReport } from "@/lib/ai-report";
import type { AssistantActionDto, AssistantProductCard, AssistantSimulationCard, ChatMessage } from "@/lib/assistant";
import { orderHref } from "@/lib/marketplace/orders";
import { isUuid } from "@/lib/routine-schedule";
import type { OrderSummary } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { ActionCard } from "./action-card";
import { LeafBadge } from "./leaf-badge";
import { ReportCard } from "./report-card";

const THUMB = 48;
/** A product for sale in the row of them: a second one shows beside it, so the row reads as one that slides. */
const LISTING_WIDTH = 156;
/** The conversation's side margin (src/app/assistant.tsx): the row of products runs through it to the screen's edge. */
const SCREEN_MARGIN = 20;

export type MessageHandlers = {
  onRetry: (message: ChatMessage) => void;
  onConfirm: (action: AssistantActionDto) => void;
  onCancel: (action: AssistantActionDto) => void;
  onOpenSimulation: (simulationId: string, saved: boolean) => void;
  onScan: () => void;
  /** A new reply has been written out in full. */
  onTyped: (id: string) => void;
  /** A saved conversation looked back on: offers still open show no buttons, failed messages no retry. */
  readOnly?: boolean;
};

/**
 * One message. The user's sit at the end in a forest bubble; Neem's sit at the start on a solid
 * card (long text never sits on glass), with the cards it brought: an action to confirm, a
 * simulation to open, a product it read, products for sale, an order, or a button to scan one.
 */
export function MessageRow({ message, handlers }: { message: ChatMessage; handlers: MessageHandlers }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const mine = message.role === "user";

  if (mine) {
    return (
      <View className="items-end" accessibilityLabel={`${t("assistant.fromYou")}: ${message.content}`}>
        <View
          className="max-w-[80%] rounded-[20px] px-4 py-2.5"
          // Forest, like the brand's call to action. The corner pointing back at the speaker is on
          // the logical side, so Arabic mirrors it.
          style={{
            borderBottomEndRadius: 6,
            opacity: message.sending ? 0.8 : 1,
            backgroundColor: colors.brand,
          }}
        >
          <Text maxFontSizeMultiplier={1.4} selectable className="text-left font-sans text-[16px] leading-[22px] text-on-brand">
            {message.content}
          </Text>
        </View>
        {message.failed && (
          <View className="mt-1.5 flex-row flex-wrap items-center justify-end gap-x-2">
            <SymbolView name={{ ios: "exclamationmark.circle", android: "error" }} size={14} tintColor={colors.danger} />
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[13px] text-foreground-muted">
              {t(`assistant.failed.${failedKey(message.failed)}`)}
            </Text>
            {message.failed !== "daily_limit" && !handlers.readOnly && <TextLink label={t("assistant.failed.retry")} onPress={() => handlers.onRetry(message)} />}
          </View>
        )}
      </View>
    );
  }

  return (
    <View className="items-start gap-2.5">
      <View
        accessible
        accessibilityLabel={`${t("assistant.fromNeem")}: ${message.content}`}
        className="max-w-[95%] flex-row items-end gap-2"
      >
        <LeafBadge size={AVATAR} />
        <GlassBubble>
          {message.typing ? (
            <TypingText text={message.content} onDone={() => handlers.onTyped(message.id)} />
          ) : (
            <Text maxFontSizeMultiplier={1.4} selectable className={REPLY_TEXT}>
              {message.content}
            </Text>
          )}
        </GlassBubble>
      </View>
      {/* Every stored reply can be reported (App Store and Google Play ask for it on AI replies). */}
      {!message.typing && isUuid(message.id) && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("assistant.reportReply")}
          onPress={() => openAiReport({ about: "assistant", id: message.id, content: message.content })}
          hitSlop={8}
          style={{ marginStart: AVATAR + 8, marginTop: -4 }}
        >
          {({ pressed }) => (
            <View className="h-7 flex-row items-center gap-1 px-1" style={{ opacity: pressed ? 0.5 : 0.85 }}>
              <SymbolView name={{ ios: "flag", android: "flag" }} size={12} tintColor={colors.foregroundMuted} />
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
                {t("assistant.reportReply")}
              </Text>
            </View>
          )}
        </Pressable>
      )}
      {/* The cards follow once the reply is written out. */}
      {message.attachments.length > 0 && !message.typing && (
        <Animated.View entering={FadeIn.duration(260)} className="w-full gap-2.5" style={{ paddingStart: AVATAR + 8 }}>
          <ListingRow attachments={message.attachments} />
          {message.attachments.map((attachment) => {
            switch (attachment.type) {
              case "action":
                return (
                  <ActionCard
                    key={attachment.action.id}
                    action={attachment.action}
                    onConfirm={() => handlers.onConfirm(attachment.action)}
                    onCancel={() => handlers.onCancel(attachment.action)}
                    onOpenSimulation={(id) => handlers.onOpenSimulation(id, false)}
                    readOnly={handlers.readOnly}
                  />
                );
              case "simulation":
                return (
                  <SimulationCard
                    key={attachment.simulation.id}
                    simulation={attachment.simulation}
                    onOpen={() => handlers.onOpenSimulation(attachment.simulation.id, attachment.simulation.savedAt !== null)}
                  />
                );
              case "product":
                return <ProductCard key={attachment.product.scanId} product={attachment.product} />;
              case "listing":
                // Together, in the row above.
                return null;
              case "order":
                return <OrderCard key={attachment.order.number} order={attachment.order} />;
              case "scan_product":
                return <ScanCard key="scan" onScan={handlers.onScan} />;
              case "report":
                return <ReportCard key={`report-${attachment.kind}-${attachment.days}`} report={attachment} />;
            }
          })}
        </Animated.View>
      )}
    </View>
  );
}

const AVATAR = 28;
// Neem's bubble: a solid card (long text never sits on glass) with a hairline rim, legible over the photo.
/**
 * Neem's bubble: frosted glass (a translucent fill over the softened backdrop, a bright hairline
 * rim, a sheen along the top edge and a soft wide shadow). The light glass, not a native glass view:
 * a conversation holds many bubbles, and the fill stays dense enough to read long text on it.
 */
const BUBBLE = "flex-shrink rounded-[20px] border border-glass-edge/80 bg-glass/65 px-4 py-3 dark:bg-glass/75";

function GlassBubble({ className = "", children }: { className?: string; children: ReactNode }) {
  const colors = useThemeColors();
  return (
    <View
      className={`${BUBBLE} ${className}`}
      style={{
        // The corner pointing back at Neem's leaf, on the logical side so Arabic mirrors it.
        borderBottomStartRadius: 6,
        boxShadow: [
          { offsetX: 0, offsetY: 10, blurRadius: 26, spreadDistance: -10, color: colors.glassShadow },
          { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.glassSheen, inset: true },
        ],
      }}
    >
      {children}
    </View>
  );
}
const REPLY_TEXT = "text-left font-sans text-[16px] leading-[23px] text-foreground";
// Writing out a reply: one word per tick, and never longer than MAX_TYPING_MS whatever its length
// (the answer is already here: the animation shouldn't keep the user waiting for it).
const TYPING_TICK_MS = 22;
const MAX_TYPING_MS = 1200;

/**
 * A reply that just arrived, written out word by word with a soft caret, the way a person types.
 * The whole text is announced to screen readers at once; with Reduce Motion it shows whole.
 */
function TypingText({ text, onDone }: { text: string; onDone: () => void }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  // Words with the spaces and line breaks after them, so the text keeps its layout as it grows.
  const pieces = useMemo(() => text.match(/\S+\s*/g) ?? [text], [text]);
  const [shown, setShown] = useState(reduceMotion ? pieces.length : 0);
  const done = shown >= pieces.length;
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    if (done) return;
    const step = Math.max(1, Math.ceil(pieces.length / (MAX_TYPING_MS / TYPING_TICK_MS)));
    const timer = setInterval(() => setShown((n) => Math.min(pieces.length, n + step)), TYPING_TICK_MS);
    return () => clearInterval(timer);
  }, [done, pieces.length]);

  useEffect(() => {
    if (done) onDoneRef.current();
  }, [done]);

  return (
    <Text maxFontSizeMultiplier={1.4} accessibilityLabel={text} className={REPLY_TEXT}>
      {pieces.slice(0, shown).join("").trimEnd()}
      {!done && <Text style={{ color: colors.mark }}> ▍</Text>}
    </Text>
  );
}

const failedKey = (code: string) =>
  code === "unanswered" || code === "network" || code === "ai_unavailable" || code === "daily_limit" || code === "ai_paused" ? code : "generic";

/**
 * A plain message from Neem, outside the stored conversation (the welcome). With `onTyped` it is
 * written out like a fresh reply, then reports when it's done.
 */
export function NeemSays({ text, onTyped }: { text: string; onTyped?: () => void }) {
  const { t } = useTranslation();
  return (
    <View accessible accessibilityLabel={`${t("assistant.fromNeem")}: ${text}`} className="max-w-[95%] flex-row items-end gap-2">
      <LeafBadge size={AVATAR} />
      <GlassBubble>
        {onTyped ? (
          <TypingText text={text} onDone={onTyped} />
        ) : (
          <Text maxFontSizeMultiplier={1.4} className={REPLY_TEXT}>
            {text}
          </Text>
        )}
      </GlassBubble>
    </View>
  );
}

/** "Neem is thinking": the reply's place in the thread while it is written. */
export function ThinkingRow() {
  const { t } = useTranslation();
  return (
    <View accessible accessibilityLabel={t("assistant.thinking")} accessibilityLiveRegion="polite" className="flex-row items-end gap-2">
      <LeafBadge size={AVATAR} />
      <GlassBubble className="h-11 justify-center">
        <PulseDots />
      </GlassBubble>
    </View>
  );
}

function Chevron() {
  const colors = useThemeColors();
  return (
    <SymbolView
      name={{ ios: "chevron.right", android: "chevron_right" }}
      size={13}
      weight="semibold"
      tintColor={colors.foregroundMuted}
      style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
    />
  );
}

/** A small label above a card's title ("Simulation", "Scanned product"). */
function Eyebrow({ children }: { children: string }) {
  return (
    <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[11px] text-foreground-muted">
      {children}
    </Text>
  );
}

function SimulationCard({ simulation, onOpen }: { simulation: AssistantSimulationCard; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const title = simulation.productName ?? simulation.productBrand ?? t("history.latestName");
  const state =
    simulation.status === "completed" || simulation.savedAt
      ? t("assistant.card.ready")
      : simulation.status === "failed"
        ? t("assistant.card.failed")
        : t("assistant.card.preparing");
  const date = new Date(simulation.savedAt ?? simulation.createdAt).toLocaleDateString(i18n.language, { day: "numeric", month: "short" });

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t("history.openLabel", { product: title })} onPress={onOpen}>
      {({ pressed }) => (
        <View className={`flex-row items-center gap-3 rounded-[20px] p-3 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.75 : 1 }}>
          <ProductThumb imagePath={null} photoUri={simulation.imageUrl} size={THUMB} radius={14} />
          <View className="flex-1">
            <Eyebrow>{`${t("assistant.card.simulation")} · ${date}`}</Eyebrow>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-0.5 text-left font-sans-semibold text-[16px] leading-[21px] text-heading">
              {title}
            </Text>
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="text-left font-sans text-[13px] text-foreground-muted">
              {state}
            </Text>
          </View>
          <Chevron />
        </View>
      )}
    </Pressable>
  );
}

/** The products for sale a reply brought, side by side: the shop's own cards, with the heart and the cart. */
function ListingRow({ attachments }: { attachments: ChatMessage["attachments"] }) {
  const listings = attachments.flatMap((a) => (a.type === "listing" ? [a.listing] : []));
  if (listings.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      directionalLockEnabled
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      style={{ marginEnd: -SCREEN_MARGIN }}
      contentContainerStyle={{ gap: CARD_GAP, paddingEnd: SCREEN_MARGIN }}
    >
      {listings.map((listing) => (
        <ListingCard key={listing.slug} product={listing} width={LISTING_WIDTH} />
      ))}
    </ScrollView>
  );
}

/** An order the reply is about, with its status now: a tap opens it. */
function OrderCard({ order }: { order: OrderSummary }) {
  const { t } = useTranslation();
  const status = t(`market.orders.status.${order.status}`);
  const eyebrow = t("assistant.card.order", { number: order.number });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${eyebrow}, ${order.shop.name}, ${status}`} onPress={() => router.push(orderHref(order.ref))}>
      {({ pressed }) => (
        <View className={`flex-row items-center gap-3 rounded-[20px] p-3 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.75 : 1 }}>
          <ListingThumb imagePath={order.imagePath} icon={order.icon} size={THUMB} />
          <View className="flex-1">
            <Eyebrow>{eyebrow}</Eyebrow>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-0.5 text-left font-sans-semibold text-[16px] leading-[21px] text-heading">
              {order.shop.name}
            </Text>
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="text-left font-sans text-[13px] text-foreground-muted">
              {status}
            </Text>
          </View>
          <Chevron />
        </View>
      )}
    </Pressable>
  );
}

function ProductCard({ product }: { product: AssistantProductCard }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const title = product.name ?? product.brand ?? "";
  const line = [product.name ? product.brand : null, product.category ? categoryName(product.category, t) : null].filter(Boolean).join(" · ");

  return (
    <View className={`flex-row items-center gap-3 rounded-[20px] p-3 ${GLASS_LITE}`}>
      <ProductThumb imagePath={null} photoUri={product.imageUrl} size={THUMB} radius={14} />
      <View className="flex-1">
        <Eyebrow>{t("assistant.card.product")}</Eyebrow>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-0.5 text-left font-sans-semibold text-[16px] leading-[21px] text-heading">
          {title}
        </Text>
        {!!line && (
          <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="text-left font-sans text-[13px] text-foreground-muted">
            {line}
          </Text>
        )}
      </View>
      {product.verified && (
        <View accessible accessibilityLabel={t("productAnalysis.verified")}>
          <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={18} tintColor={colors.mark} />
        </View>
      )}
    </View>
  );
}

function ScanCard({ onScan }: { onScan: () => void }) {
  const { t } = useTranslation();
  return (
    <View className={`rounded-[22px] p-4 ${GLASS_LITE}`}>
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] leading-[22px] text-heading">
        {t("assistant.card.scanTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mb-3 mt-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
        {t("assistant.card.scanBody")}
      </Text>
      <PrimaryButton compact label={t("scanTab.cta")} onPress={onScan} />
    </View>
  );
}
