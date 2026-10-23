import MaskedView from "@react-native-masked-view/masked-view";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import { initialWindowMetrics } from "react-native-safe-area-context";

import { AssistantEmpty } from "@/components/assistant/assistant-intro";
import { AssistantBackdrop, AssistantTopBar, useAssistantTopInset } from "@/components/assistant/assistant-chrome";
import { AssistantMenu } from "@/components/assistant/assistant-menu";
import { Composer } from "@/components/assistant/composer";
import { type MessageHandlers, MessageRow, ThinkingRow } from "@/components/assistant/message-row";
import { JumpToLatest, ScrollTopButton } from "@/components/assistant/scroll-helpers";
import { ASSISTANT_NOTE_SPACE, FLOATING_SCAN, SCAN_BUTTON_GAP, SCAN_BUTTON_LIFT, SCAN_BUTTON_SIZE, useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { alertFlowError } from "@/components/simulation-flow/flow-errors";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { MedicalDisclaimerSheet } from "@/components/simulation-flow/medical-disclaimer-sheet";
import { ErrorState } from "@/components/states/error-state";
import { useAccount } from "@/lib/account";
import { type AssistantActionDto, useAssistant } from "@/lib/assistant";
import { usePlus } from "@/lib/purchases";
import { useMedicalDisclaimer } from "@/lib/medical-disclaimer";
import { useKeyboardHeight } from "@/lib/use-keyboard-height";
import { SOFT_SPRING } from "@/theme/motion";

// The reader counts as at the bottom within this distance of it, and near the top within TOP_SLACK.
const BOTTOM_SLACK = 80;
// The message field's height (its 40 pt line and padding).
const FIELD_HEIGHT = 52;
const TOP_SLACK = 240;

/**
 * Neem Assistant tab (Neem Plus), edge to edge above the tab bar: sunlit leaves behind it (the same
 * scene at night in dark mode), floating glass controls at the top (Back to Home, Neem's name, the "⋯" options), the
 * conversation, and the message field above the tab bar (on the keyboard while typing). It knows the user's skin profile, products, routines and
 * simulations, and starts a simulation or manages a routine once the user confirms on a card.
 * Without Plus it shows what the assistant does and leads to the paywall.
 */
export default function AssistantScreen() {
  const { t } = useTranslation();
  const { height: screenHeight } = useWindowDimensions();
  const account = useAccount();
  const plus = usePlus();
  // Plus is known once the account has loaded (or the store just reported a purchase).
  const access = plus ? "plus" : account.state.status === "ready" ? "free" : "unknown";
  const chat = useAssistant(access === "plus");
  const keyboard = useKeyboardHeight();
  const scrollRef = useRef<ScrollView>(null);
  // Where the reader is: the latest message is only followed while they're at the bottom, so a reply
  // being written out never pulls them away from what they're reading further up.
  const atBottomRef = useRef(true);
  const lastOffset = useRef(0);
  const [atBottom, setAtBottom] = useState(true);
  const [showTop, setShowTop] = useState(false);
  // The message field's block (field, disclaimer, the room under them), measured: the "jump to
  // latest" pill floats just above it.
  const [composerHeight, setComposerHeight] = useState(0);

  const tabBarSpace = useTabBarSpace();
  // iOS: the message field shares its line with the floating Scan button (placed from the window's
  // bottom, whose safe area doesn't count the tab bar). Android: above the glass tab bar.
  // Centred on the (taller) Scan button.
  const fieldBottom = FLOATING_SCAN ? (initialWindowMetrics?.insets.bottom ?? 0) + SCAN_BUTTON_LIFT + (SCAN_BUTTON_SIZE - FIELD_HEIGHT) / 2 : tabBarSpace + 10;
  // The field and, under it, the disclaimer: on the keyboard while typing (the Scan button steps
  // aside then); otherwise the disclaimer fills the room the Scan button rises by on this tab.
  const composerStyle = useAnimatedStyle(() => ({ paddingBottom: Math.max(keyboard.get() + 6, fieldBottom) }));

  // Arriving on the tab, the field narrows on a spring to make room for the Scan button, like the
  // tabs' own entrances; it widens again while the keyboard is up (the button is hidden then).
  const reduceMotion = useReducedMotion();
  const besideScan = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      if (!FLOATING_SCAN) return;
      besideScan.set(reduceMotion ? 1 : withSpring(1, SOFT_SPRING));
      return () => besideScan.set(0);
    }, [besideScan, reduceMotion]),
  );
  const fieldStyle = useAnimatedStyle(() => ({
    marginEnd: besideScan.get() * interpolate(keyboard.get(), [0, 60], [SCAN_BUTTON_SIZE + SCAN_BUTTON_GAP, 0], "clamp"),
  }));

  const locked = access === "free" || chat.state.status === "locked";
  // The tab bar opens the paywall for Neem Free; reached another way (a link, Plus just ended),
  // the screen does the same: back to Home, with the paywall over it.
  useFocusEffect(
    useCallback(() => {
      if (!locked) return;
      router.navigate("/home");
      router.push("/paywall");
    }, [locked]),
  );
  const ready = !locked && chat.state.status === "ready";
  const thinking = chat.messages.some((m) => m.sending);
  const typing = chat.messages.some((m) => m.typing);

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    const y = contentOffset.y;
    const bottom = contentSize.height - (y + layoutMeasurement.height) < BOTTOM_SLACK;
    atBottomRef.current = bottom;
    setAtBottom(bottom);
    // "Back to top" while scrolling up through the conversation, gone near the top or going down.
    const delta = y - lastOffset.current;
    lastOffset.current = y;
    if (y < TOP_SLACK || bottom) setShowTop(false);
    else if (delta < -6) setShowTop(true);
    else if (delta > 6) setShowTop(false);
  };
  const toBottom = () => {
    atBottomRef.current = true;
    scrollRef.current?.scrollToEnd({ animated: true });
  };
  const toTop = () => {
    setShowTop(false);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };
  // Sending a message brings the conversation back to its end.
  const send = (text: string) => {
    chat.send(text);
    toBottom();
  };

  // Where the floating top controls end, and the fade that lets the conversation slip under them
  // and under the message field (hidden behind them, fading in just below the controls and out at the field's top).
  const topInset = useAssistantTopInset();
  const pct = (y: number) => `${Math.min(100, Math.max(0, (y / screenHeight) * 100)).toFixed(2)}%`;
  const fieldTop = screenHeight - composerHeight;
  const edgeFade = `linear-gradient(to bottom, #0000 ${pct(topInset - 16)}, #000 ${pct(topInset + 16)}, #000 ${pct(fieldTop - 8)}, #0000 ${pct(fieldTop + 26)})`;

  // A tab has nothing behind it: Back leads to Home.
  const goBack = () => router.navigate("/home");

  // A simulation offered here asks for the one-time "not medical advice" acknowledgement first,
  // like Continue on the relevance screen; the offer goes ahead once it's accepted.
  const disclaimer = useMedicalDisclaimer();
  const [awaitingDisclaimer, setAwaitingDisclaimer] = useState<AssistantActionDto | null>(null);

  const confirm = async (action: AssistantActionDto) => {
    try {
      const updated = await chat.decide(action, "confirm");
      // A new simulation: on to its progress, like "Continue" on the relevance screen.
      if (updated.kind === "start_simulation" && updated.status === "completed" && updated.simulationId) {
        router.push({ pathname: "/simulate/preparing", params: { simulationId: updated.simulationId } });
      }
    } catch (err) {
      alertFlowError(t, err, "assistant-action");
    }
  };

  const handlers: MessageHandlers = {
    onRetry: chat.retry,
    onConfirm: (action) => {
      if (action.kind === "start_simulation" && disclaimer.needed) setAwaitingDisclaimer(action);
      else void confirm(action);
    },
    onCancel: (action) => {
      chat.decide(action, "cancel").catch((err) => alertFlowError(t, err, "assistant-action"));
    },
    // A saved result opens as History does (view only); one still being made opens on its progress.
    onOpenSimulation: (simulationId, saved) =>
      router.push(
        saved
          ? { pathname: "/simulate/simulation", params: { simulationId, from: "history" } }
          : { pathname: "/simulate/preparing", params: { simulationId } },
      ),
    onScan: () => router.push("/scan-product"),
    onTyped: chat.finishTyping,
  };

  // "Clear conversation": an unsaved conversation is deleted, a saved one stays in the saved list.
  const clear = () =>
    Alert.alert(t("assistant.clearTitle"), t(chat.saved.current ? "assistant.clearBodySaved" : "assistant.clearBody"), [
      { text: t("assistant.cancel"), style: "cancel" },
      {
        text: t("assistant.clearConfirm"),
        style: "destructive",
        onPress: () => void chat.clear().catch((err) => alertFlowError(t, err, "assistant-clear")),
      },
    ]);
  const save = () => void chat.save().catch((err) => alertFlowError(t, err, "assistant-save"));

  return (
    <View className="flex-1 bg-canvas">
      <AssistantBackdrop />

      {/* Neem Free: nothing here; the paywall opens over Home instead (see the effect above). */}
      {locked ? null : (
        <>
          {/* The conversation runs edge to edge, behind the floating controls and the message field,
              fading out under them instead of stopping at a hard edge. */}
          <MaskedView
            style={{ position: "absolute", inset: 0 }}
            maskElement={<View style={{ flex: 1, experimental_backgroundImage: edgeFade }} />}
          >
            <ScrollView
              ref={scrollRef}
              className="flex-1"
              contentContainerStyle={{ paddingHorizontal: 20, paddingTop: topInset + 12, paddingBottom: composerHeight + 14, gap: 14 }}
              keyboardDismissMode="interactive"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              onScroll={onScroll}
              scrollEventThrottle={32}
              // New messages and replies (and a reply as it is written out): keep the latest in view,
              // unless the reader has scrolled up.
              onContentSizeChange={() => atBottomRef.current && scrollRef.current?.scrollToEnd({ animated: true })}
            >
              {(chat.state.status === "loading" || access === "unknown") && <ConversationSkeleton label={t("simulationFlow.loading")} />}
              {chat.state.status === "error" && access === "plus" && (
                <ErrorState onRetry={() => void chat.reload()} />
              )}
              {ready && chat.messages.length === 0 && <AssistantEmpty onAsk={send} />}
              {ready && chat.messages.map((message) => <MessageRow key={message.requestId ?? message.id} message={message} handlers={handlers} />)}
              {ready && thinking && <ThinkingRow />}
            </ScrollView>
          </MaskedView>

          {showTop && (
            <View pointerEvents="box-none" className="absolute inset-x-0 items-center" style={{ top: topInset + 12 }}>
              <ScrollTopButton onPress={toTop} />
            </View>
          )}

          {/* Neem is answering while the reader is further up: the way down to it, above the field. */}
          {!atBottom && (thinking || typing) && composerHeight > 0 && (
            <View pointerEvents="box-none" className="absolute inset-x-0 z-10 items-center" style={{ bottom: composerHeight + 10 }}>
              <JumpToLatest onPress={toBottom} />
            </View>
          )}

          <Animated.View className="absolute inset-x-0 bottom-0 px-4" style={composerStyle} onLayout={(e) => setComposerHeight(Math.round(e.nativeEvent.layout.height))}>
            <Animated.View style={fieldStyle}>
              <Composer onSend={send} disabled={!ready} />
            </Animated.View>
            <Text
              maxFontSizeMultiplier={1}
              numberOfLines={1}
              className="text-center font-sans text-[11px] leading-[14px] text-foreground-muted"
              style={{ marginTop: ASSISTANT_NOTE_SPACE - 14 }}
            >
              {t("assistant.disclaimer")}
            </Text>
          </Animated.View>
        </>
      )}

      {/* Floating top controls: Back, Neem's name, the conversation's options. */}
      <AssistantTopBar
        title={t("assistant.title")}
        accessibilityLabel={thinking ? `${t("assistant.title")}, ${t("assistant.thinking")}` : undefined}
        onBack={goBack}
        end={
          locked ? undefined : (
            <AssistantMenu
              canSave={ready && chat.messages.length > 0 && !chat.saved.current}
              canClear={ready && chat.messages.length > 0}
              hasSaved={chat.saved.count > 0}
              onSave={save}
              onOpenSaved={() => router.push("/assistant-saved")}
              onClear={clear}
            />
          )
        }
      />

      {awaitingDisclaimer && (
        <MedicalDisclaimerSheet
          onClose={() => setAwaitingDisclaimer(null)}
          onAccept={() => {
            const action = awaitingDisclaimer;
            setAwaitingDisclaimer(null);
            disclaimer.accept();
            void confirm(action);
          }}
        />
      )}
    </View>
  );
}

/** The conversation on its way: a reply and a question in their own shapes. */
function ConversationSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label} className="gap-5">
      <View className="flex-row items-end gap-2.5">
        <Skeleton width={28} height={28} radius={14} />
        <Skeleton width="72%" height={76} radius={20} />
      </View>
      <View className="items-end">
        <Skeleton width="54%" height={44} radius={20} />
      </View>
      <View className="flex-row items-end gap-2.5">
        <Skeleton width={28} height={28} radius={14} />
        <Skeleton width="64%" height={58} radius={20} />
      </View>
    </SkeletonGroup>
  );
}
