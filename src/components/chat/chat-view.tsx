import { router, useIsFocused } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActionSheetIOS, Alert, FlatList, Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { HeaderBack, HeaderButton, PageHeader } from "@/components/page/page-header";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { TextInput } from "@/components/text-input";
import { tellTyping, useChatsShown, usePresence } from "@/lib/live";
import { shopHref } from "@/lib/marketplace/catalog";
import { pickChatProduct } from "@/lib/marketplace/chat-pick";
import { type ChatDraft, useChat } from "@/lib/marketplace/chats";
import { useMyShop } from "@/lib/marketplace/my-shop";
import { openReport } from "@/lib/report";
import { useKeyboardHeight } from "@/lib/use-keyboard-height";
import { chatRef } from "@/shared/live/presence";
import { type ChatAbout, type ChatAsk, type ChatSide, type ChatThread, endsGroup, lastSeen, MAX_MESSAGE, messageText, openWish } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { AboutCard } from "./about-card";
import { ChatAvatar } from "./chat-avatar";
import { chatDay, sameDay } from "./chat-time";
import { ChatTray } from "./chat-tray";
import { MessageBubble } from "./message-bubble";
import { ReadyAnswers } from "./ready-answers";

/**
 * One chat (PLAN.md 7.12), the same for a buyer and a shop: who it is with and whether they are there,
 * the messages with the latest at the bottom, and the field on the keyboard with + for everything
 * else. Opened from a product or an order, what it is about goes with the first message.
 */
export function ChatView({ side, chatKey, nameHint, about = null }: { side: ChatSide; chatKey: string; nameHint?: string; about?: ChatAbout | null }) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const footerStyle = useAnimatedStyle(() => ({ paddingBottom: Math.max(keyboard.get() + 8, insets.bottom + 8) }));
  const focused = useIsFocused();
  const { state, chat, messages, block, more, earlier, loadEarlier, send, retry, setBlocked } = useChat(side, chatKey, focused);
  const [attached, setAttached] = useState(about);
  const { shop: mine } = useMyShop();
  const shop = side === "buyer" ? chatKey : mine.status === "ready" ? (mine.shop?.slug ?? "") : "";

  useChatsShown(side, [chatKey], focused ? chatKey : null);
  const presence = usePresence();
  const reachable = !!chat && !block && !chat.closed;
  const online = reachable && presence.online.has(chatRef(side, chatKey));
  const typing = reachable && presence.typing.has(chatRef(side, chatKey));

  const name = chat ? (chat.name ?? t("market.chat.buyer")) : (nameHint ?? "");
  const seen = lastSeen(messages, side, chat?.seenAt ?? null);
  const started = messages.length > 0;
  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  const sendDraft = (draft: ChatDraft) => {
    tellTyping(false);
    send(draft);
  };
  const suggest = (wish: Parameters<typeof pickChatProduct>[0]["wish"]) =>
    pickChatProduct({ side: "shop", shop, wish, onPick: (picked, simulate) => sendDraft({ about: picked, content: { kind: "product", simulate }, sending: { kind: simulate ? "simulate" : "product" } }) });

  const askToBlock = () =>
    Alert.alert(t("market.chat.blockTitle", { name }), t("market.chat.blockBody"), [
      { text: t("market.chat.cancel"), style: "cancel" },
      { text: t("market.chat.blockConfirm"), style: "destructive", onPress: () => setBlocked(name, true) },
    ]);
  const chatId = chat?.id;
  const options = [
    ...(side === "buyer" ? [{ text: t("market.product.visitShop", { shop: name }), onPress: () => router.push(shopHref(chatKey)) }] : []),
    // Nobody to report or block before a first message.
    ...(chatId && started
      ? [
          { text: t("market.chat.reportChat"), onPress: () => openReport({ kind: "chat", subject: chatId, label: name }) },
          block === "me" ? { text: t("market.chat.unblock", { name }), onPress: () => setBlocked(name, false) } : { text: t("market.chat.block", { name }), onPress: askToBlock, style: "destructive" as const },
        ]
      : []),
  ];
  const openOptions = () => {
    if (Platform.OS !== "ios") return Alert.alert(name, undefined, [...options, { text: t("market.chat.cancel"), style: "cancel" }]);
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...options.map((option) => option.text), t("market.chat.cancel")], cancelButtonIndex: options.length, destructiveButtonIndex: options.findIndex((option) => "style" in option) },
      (index) => options[index]?.onPress(),
    );
  };

  return (
    <View className="flex-1 bg-canvas">
      <PageHeader
        title={name}
        start={<HeaderBack label={t("market.product.back")} onPress={back} />}
        middle={<ChatPerson side={side} chat={chat} name={name} online={online} typing={typing} onPress={side === "buyer" && chat ? () => router.push(shopHref(chatKey)) : undefined} />}
        end={chat && options.length > 0 ? <HeaderButton icon={{ ios: "ellipsis", android: "more_horiz" }} label={t("market.chat.options")} onPress={openOptions} /> : undefined}
      />

      {state.status === "error" ? (
        <View className="flex-1 justify-center px-4">
          <ErrorState reason={state.notFound ? "notFound" : "auto"} body={state.notFound ? undefined : t("market.chat.loadFailed")} onRetry={state.notFound ? undefined : state.retry} />
        </View>
      ) : !chat ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="flex-1 justify-end gap-4 px-4 pb-4">
          <Skeleton width="60%" height={44} radius={20} />
          <View className="items-end">
            <Skeleton width="50%" height={44} radius={20} />
          </View>
          <Skeleton width="70%" height={66} radius={20} />
        </SkeletonGroup>
      ) : started ? (
        // Upside down, so the latest is always at the bottom, also while the keyboard opens.
        <FlatList
          inverted
          className="flex-1"
          data={messages.toReversed()}
          keyExtractor={(message) => message.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 }}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
          onEndReached={() => earlier === "idle" && void loadEarlier()}
          onEndReachedThreshold={0.6}
          ListHeaderComponent={typing ? <TypingBubble name={name} /> : null}
          ListFooterComponent={
            earlier === "loading" ? (
              <View className="items-center py-4">
                <PulseDots />
              </View>
            ) : more ? (
              <Pressable accessibilityRole="button" onPress={() => void loadEarlier()} className={`my-3 h-9 justify-center self-center rounded-full px-4 active:opacity-60 ${GLASS_LITE}`}>
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-heading">
                  {t("market.chat.earlier")}
                </Text>
              </Pressable>
            ) : null
          }
          renderItem={({ item, index }) => {
            const older = messages[messages.length - index - 2];
            const newer = messages[messages.length - index];
            return (
              <View>
                {(!older || !sameDay(older.at, item.at)) && (
                  <Text maxFontSizeMultiplier={1.2} className="mb-3 mt-2 text-center font-sans-medium text-[12px] text-foreground-muted">
                    {chatDay(item.at, t, i18n.language)}
                  </Text>
                )}
                <MessageBubble message={item} side={side} name={name} shop={shop} last={endsGroup(item, newer)} seen={item.id === seen} onRetry={() => retry(item.id)} onSuggest={suggest} />
              </View>
            );
          }}
        />
      ) : (
        <View className="flex-1 items-center justify-center px-8">
          <ChatAvatar name={chat.name} logoPath={chat.logoPath} size={72} online={online} />
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mt-4 text-center font-sans-semibold text-[19px] leading-[25px] text-heading">
            {t("market.chat.startTitle", { shop: name })}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
            {t("market.chat.emptySmart")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-3 text-center font-sans text-[13px] leading-[19px] text-foreground-muted">
            {t("market.chat.startBody")}
          </Text>
        </View>
      )}

      {chat && (
        <Animated.View className="border-border bg-canvas px-4 pt-2.5" style={[{ borderTopWidth: StyleSheet.hairlineWidth }, footerStyle]}>
          {block || chat.closed ? (
            <View accessibilityLiveRegion="polite" className="items-center gap-2 py-2">
              <Text maxFontSizeMultiplier={1.3} className="text-center font-sans text-[14px] leading-[20px] text-foreground-muted">
                {block === "me" ? t("market.chat.blockedMe", { name }) : block === "them" ? t("market.chat.blockedThem", { name }) : t("market.chat.closed")}
              </Text>
              {block === "me" && (
                <Pressable accessibilityRole="button" onPress={() => setBlocked(name, false)} className={`h-10 justify-center rounded-full px-5 active:opacity-60 ${GLASS_LITE}`}>
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-heading">
                    {t("market.chat.unblock", { name })}
                  </Text>
                </Pressable>
              )}
            </View>
          ) : (
            <View className="gap-2.5">
              {side === "shop" && <ReadyAnswers answers={messages.at(-1)?.from === "shop" ? [] : chat.answers} wish={openWish(messages)} shop={shop} onSend={sendDraft} />}
              <MessageField side={side} shop={shop} chat={chat} about={attached} onAbout={setAttached} asks={side === "buyer" && (attached !== null || !started)} onSend={sendDraft} />
            </View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

/** Who it is with, in the header: there now, writing, or how soon the shop usually answers. */
function ChatPerson({ side, chat, name, online, typing, onPress }: { side: ChatSide; chat: ChatThread | null; name: string; online: boolean; typing: boolean; onPress?: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const status = typing ? t("market.chat.typing") : online ? t("market.chat.online") : chat?.replies ? t(`market.chat.replies.${chat.replies}`) : t(side === "buyer" ? "market.chat.shopStatus" : "market.chat.buyerStatus");
  return (
    <Pressable accessibilityRole={onPress ? "link" : "header"} accessibilityLabel={`${name}, ${status}`} accessibilityHint={onPress && t("market.chat.seeShop")} disabled={!onPress} onPress={onPress} className="flex-1 flex-row items-center gap-2.5 active:opacity-60">
      <ChatAvatar name={chat ? chat.name : name || null} logoPath={chat?.logoPath ?? null} size={38} online={online} />
      <View className="flex-1">
        <View className="flex-row items-center gap-1">
          <Text numberOfLines={1} maxFontSizeMultiplier={1.15} className="shrink text-left font-sans-semibold text-[16px] leading-[21px] text-heading">
            {name}
          </Text>
          {chat?.verified && <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={14} tintColor={colors.mark} />}
        </View>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.15} accessibilityLiveRegion="polite" className={`text-left text-[13px] leading-[17px] ${online || typing ? "font-sans-medium text-mark" : "font-sans text-foreground-muted"}`}>
          {status}
        </Text>
      </View>
    </Pressable>
  );
}

function TypingBubble({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <View accessible accessibilityLabel={t("market.chat.typingName", { name })} className="items-start pb-3">
      <GlassSurface radius={20} className="h-[42px] justify-center px-4">
        <PulseDots />
      </GlassSurface>
    </View>
  );
}

/** The field between + and send; for a buyer starting out, usual questions that go in one tap. */
function MessageField({
  side,
  shop,
  chat,
  about,
  onAbout,
  asks,
  onSend,
}: {
  side: ChatSide;
  shop: string;
  chat: ChatThread;
  about: ChatAbout | null;
  onAbout: (about: ChatAbout | null) => void;
  asks: boolean;
  onSend: (draft: ChatDraft) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [text, setText] = useState("");
  const [tray, setTray] = useState(false);
  const words = messageText(text);
  const ready = words !== null || about !== null;
  const questions: readonly ChatAsk[] = about?.kind === "order" ? ["whereOrder", "changeAddress"] : about ? ["available", "deliveryTime"] : ["deliveryTime", "returns"];
  const submit = () => {
    onSend({ text: words ?? "", about });
    setText("");
    onAbout(null);
  };
  const ask = (question: ChatAsk) => {
    onSend({ text: t(`market.chat.ask.${question}`), about, content: { kind: "ask", ask: question }, sending: { kind: "ask", ask: question } });
    onAbout(null);
  };
  const toggleTray = () => {
    if (!tray) Keyboard.dismiss();
    setTray(!tray);
  };
  return (
    <View className="gap-2.5">
      {asks && !text && !tray && (
        <View className="flex-row flex-wrap gap-2">
          {questions.map((question) => (
            <Pressable key={question} accessibilityRole="button" onPress={() => ask(question)} className={`min-h-9 justify-center rounded-full px-3.5 py-1.5 active:opacity-60 ${GLASS_LITE}`}>
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading">
                {t(`market.chat.ask.${question}`)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {about && <AboutCard about={about} onRemove={() => onAbout(null)} />}
      <View className="flex-row items-end gap-2">
        <Pressable accessibilityRole="button" accessibilityLabel={t(tray ? "market.chat.closeAdd" : "market.chat.add")} accessibilityState={{ expanded: tray }} onPress={toggleTray} hitSlop={4} className="active:opacity-60">
          <View className={`h-[50px] w-[44px] items-center justify-center rounded-full ${tray ? GLASS_LITE : ""}`}>
            <SymbolView name={tray ? { ios: "xmark", android: "close" } : { ios: "plus", android: "add" }} size={tray ? 17 : 22} weight="medium" tintColor={colors.mark} />
          </View>
        </Pressable>
        <View className="flex-1 flex-row items-end gap-1 rounded-[26px] border border-input/80 bg-surface py-1 pe-1 ps-4">
          <TextInput
            value={text}
            onChangeText={(value) => {
              setText(value);
              tellTyping(value.trim() !== "");
            }}
            onFocus={() => setTray(false)}
            placeholder={t("market.chat.placeholder")}
            placeholderTextColor={colors.foregroundMuted}
            accessibilityLabel={t("market.chat.placeholder")}
            multiline
            maxLength={MAX_MESSAGE}
            maxFontSizeMultiplier={1.4}
            submitBehavior="newline"
            className="max-h-[120px] min-h-[42px] flex-1 py-2.5 text-left font-sans text-[16px] leading-[21px] text-foreground"
            style={{ textAlignVertical: "center" }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={t("market.chat.send")} accessibilityState={{ disabled: !ready }} disabled={!ready} onPress={submit} hitSlop={6}>
            {({ pressed }) => (
              <View className={`h-[42px] w-[42px] items-center justify-center rounded-full ${ready ? "" : "bg-foreground-muted/15"}`} style={{ opacity: pressed ? 0.8 : 1, ...(ready && { backgroundColor: colors.brand }) }}>
                <SymbolView name={{ ios: "arrow.up", android: "arrow_upward" }} size={18} weight="semibold" tintColor={ready ? colors.onBrand : colors.foregroundMuted} />
              </View>
            )}
          </Pressable>
        </View>
      </View>
      {tray && <ChatTray side={side} shop={shop} orders={chat.orders} onAttach={onAbout} onSend={onSend} onClose={() => setTray(false)} />}
    </View>
  );
}
