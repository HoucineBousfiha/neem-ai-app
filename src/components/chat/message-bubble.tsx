import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ownPhoto } from "@/lib/marketplace/chats";
import { openReport } from "@/lib/report";
import type { ChatSide, ChatWish, ShownMessage } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { AnswerCard, FileCard, InviteCard, OrderCard, PhotoCard, ProductCard, WishCard } from "./chat-cards";
import { chatTime } from "./chat-time";

/**
 * One message: mine at the end in the brand's green, the other side's at the start on a card, with
 * Report beside its time. What it brings (a product, an order, a photo…) sits above its words.
 */
export function MessageBubble({
  message,
  side,
  name,
  shop,
  last,
  seen,
  onRetry,
  onSuggest,
}: {
  message: ShownMessage;
  side: ChatSide;
  /** Who the chat is with. */
  name: string;
  /** The shop's slug, whichever side reads. */
  shop: string;
  /** The last of a few in a row: its time shows. */
  last: boolean;
  /** The other side has read up to here. */
  seen: boolean;
  onRetry: () => void;
  /** A shop answers what a buyer is looking for. */
  onSuggest: (wish: ChatWish) => void;
}) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const mine = message.from === side;
  const failed = message.state === "failed";
  const { content, about, removed } = message;
  const note = "text-left font-sans text-[12px] text-foreground-muted";
  // A question tapped reads in each one's own language; an answer's card says it all.
  const text = removed ? t("market.chat.removed") : content?.kind === "ask" ? t(`market.chat.ask.${content.ask}`) : content?.kind === "answer" ? "" : message.text;
  const words = (
    <Text selectable={!removed} maxFontSizeMultiplier={1.4} className={`text-left font-sans text-[16px] leading-[22px] ${removed ? "text-foreground-muted" : mine ? "text-on-brand" : "text-foreground"}`}>
      {text}
    </Text>
  );

  return (
    <View className={`${mine ? "items-end" : "items-start"} ${last || !mine ? "pb-3" : "pb-1.5"}`}>
      <View className={`max-w-[86%] gap-1.5 ${mine ? "items-end" : "items-start"}`}>
        {about?.kind === "product" &&
          (content?.kind === "product" && content.simulate ? <InviteCard product={about} side={side} shop={shop} shopName={name} /> : <ProductCard product={about} side={side} shop={shop} />)}
        {about?.kind === "order" && <OrderCard order={about} side={side} />}
        {content?.kind === "answer" && <AnswerCard answer={content.answer} />}
        {content?.kind === "wish" && <WishCard wish={content} onSuggest={side === "shop" ? () => onSuggest(content) : undefined} />}
        {content?.kind === "photo" && <PhotoCard id={message.id} {...content} url={ownPhoto(message.id) ?? content.url} full={content.full} sending={!!message.state} />}
        {content?.kind === "file" && <FileCard url={content.url} name={content.name} bytes={content.size} />}
        {!text ? null : mine && !removed ? (
          <View className="rounded-[20px] px-4 py-2.5" style={{ borderBottomEndRadius: 6, opacity: message.state ? 0.75 : 1, backgroundColor: colors.brand }}>
            {words}
          </View>
        ) : (
          <GlassSurface radius={20} className="px-4 py-2.5">
            {words}
          </GlassSurface>
        )}
      </View>

      {failed ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onRetry} className="mt-1 flex-row items-center gap-1.5 active:opacity-60">
          <SymbolView name={{ ios: "exclamationmark.circle", android: "error" }} size={14} tintColor={colors.danger} />
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[13px]" style={{ color: colors.danger }}>
            {t("market.chat.notSent")}
          </Text>
        </Pressable>
      ) : mine ? (
        (last || seen) && (
          <Text maxFontSizeMultiplier={1.2} className={`mt-1 px-1 ${note}`}>
            {message.state ? t("market.chat.sending") : [chatTime(message.at, i18n.language), seen && t("market.chat.seen")].filter(Boolean).join(" · ")}
          </Text>
        )
      ) : (
        <View className="mt-1 flex-row items-center gap-3 px-1">
          <Text maxFontSizeMultiplier={1.2} className={note}>
            {chatTime(message.at, i18n.language)}
          </Text>
          {!removed && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("report.titles.message")}
              hitSlop={{ top: 8, bottom: 10, left: 8, right: 14 }}
              onPress={() => openReport({ kind: "message", subject: message.id, label: name, content: text || (content?.kind === "file" ? content.name : content?.kind === "photo" ? t("market.chat.photo") : about?.kind === "product" ? about.name : null) })}
              className="flex-row items-center gap-1 active:opacity-60"
            >
              <SymbolView name={{ ios: "flag", android: "flag" }} size={11} tintColor={colors.foregroundMuted} />
              <Text maxFontSizeMultiplier={1.2} className={note}>
                {t("market.chat.report")}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
