import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Fragment, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { useChatsShown, usePresence } from "@/lib/live";
import { chatHref, useChats } from "@/lib/marketplace/chats";
import { chatRef } from "@/shared/live/presence";
import { MAX_CHATS_WATCHED } from "@/shared/live/protocol";
import type { ChatSide, ChatSummary } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { ChatAvatar } from "./chat-avatar";
import { chatDay, chatTime, sameDay } from "./chat-time";
import { BRINGS_ICONS, useLastLine } from "./chat-words";

const AVATAR = 48;

/** Messages (PLAN.md 7.12): a buyer's chats with shops, or a shop's with its buyers, the latest first. */
export function ChatList({ side }: { side: ChatSide }) {
  const { t } = useTranslation();
  const { state, chats, refresh } = useChats(side);
  useChatsShown(side, useMemo(() => chats?.filter((chat) => !chat.block).slice(0, MAX_CHATS_WATCHED).map((chat) => chat.key) ?? [], [chats]));
  const presence = usePresence();
  return (
    <Subpage title={t("market.chat.title")} backLabel={t("market.product.back")} onRefresh={refresh}>
      {chats && chats.length > 0 ? (
        <GlassSurface radius={16} className="mt-3 overflow-hidden">
          {chats.map((chat, index) => (
            <Fragment key={chat.key}>
              {index > 0 && <View className="me-4 bg-border" style={{ marginStart: AVATAR + 28, height: StyleSheet.hairlineWidth }} />}
              <ChatRow chat={chat} side={side} online={!chat.block && presence.online.has(chatRef(side, chat.key))} typing={!chat.block && presence.typing.has(chatRef(side, chat.key))} />
            </Fragment>
          ))}
        </GlassSurface>
      ) : chats ? (
        <View className="mt-3">
          <ErrorState
            reason="notFound"
            icon={{ ios: "bubble.left.and.bubble.right", android: "forum" }}
            title={t("market.chat.emptyTitle")}
            body={t(side === "buyer" ? "market.chat.emptyBody" : "market.chat.shopEmptyBody")}
          />
        </View>
      ) : state.status === "error" ? (
        <View className="mt-3">
          <ErrorState body={t("market.chat.loadFailed")} onRetry={state.retry} />
        </View>
      ) : (
        <SkeletonGroup label={t("simulationFlow.loading")} className="mt-4 gap-5 px-3">
          {[0, 1, 2, 3].map((row) => (
            <View key={row} className="flex-row items-center gap-3">
              <Skeleton width={AVATAR} height={AVATAR} radius={AVATAR / 2} />
              <View className="flex-1 gap-2">
                <Skeleton width="45%" height={15} />
                <Skeleton width="75%" height={13} />
              </View>
            </View>
          ))}
        </SkeletonGroup>
      )}
    </Subpage>
  );
}

function ChatRow({ chat, side, online, typing }: { chat: ChatSummary; side: ChatSide; online: boolean; typing: boolean }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const name = chat.name ?? t("market.chat.buyer");
  const { last } = chat;
  const said = useLastLine()(chat);
  const line = typing ? t("market.chat.typing") : last.from === side && !last.removed ? t("market.chat.you", { text: said }) : said;
  const when = sameDay(last.at, new Date().toISOString()) ? chatTime(last.at, i18n.language) : chatDay(last.at, t, i18n.language);
  const waiting = chat.unread > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, online ? t("market.chat.online") : "", line, when, waiting ? t("market.chat.unread", { count: chat.unread }) : ""].filter(Boolean).join(", ")}
      onPress={() => router.push(chatHref(side, chat.key, name))}
      className="flex-row items-center gap-3 px-4 py-3 active:bg-heading/5"
    >
      <ChatAvatar name={chat.name} logoPath={chat.logoPath} size={AVATAR} online={online} />
      <View className="flex-1">
        <View className="flex-row items-center gap-3">
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-semibold text-[16px] text-heading">
            {name}
          </Text>
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
            {when}
          </Text>
        </View>
        <View className="mt-0.5 flex-row items-center gap-1.5">
          {last.brings && !typing && <SymbolView name={BRINGS_ICONS[last.brings]} size={14} tintColor={colors.foregroundMuted} />}
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className={`flex-1 text-left text-[14px] leading-[20px] ${typing ? "font-sans-medium text-mark" : waiting ? "font-sans-medium text-heading" : "font-sans text-foreground-muted"}`}>
            {line}
          </Text>
          {waiting && (
            <View className="h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5" style={{ backgroundColor: colors.brand }}>
              <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[12px] text-on-brand">
                {chat.unread > 99 ? "99+" : chat.unread}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}
