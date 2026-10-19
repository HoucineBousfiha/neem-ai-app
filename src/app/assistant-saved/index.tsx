import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AssistantBackdrop, AssistantTopBar, useAssistantTopInset } from "@/components/assistant/assistant-chrome";
import { GLASS_LITE } from "@/components/glass/glass-surface";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { useApi } from "@/lib/api";
import type { AssistantSavedConversationDto } from "@/lib/assistant-types";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/** Saved conversations, latest saved first, each named after its first question; opens it. */
export default function SavedConversations() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const api = useApi();
  const insets = useSafeAreaInsets();
  const topInset = useAssistantTopInset();
  const [state, setState] = useState<{ status: "loading" } | { status: "error" } | { status: "ready"; list: AssistantSavedConversationDto[] }>({
    status: "loading",
  });

  const load = useCallback(async () => {
    try {
      const response = await api("/api/assistant/conversations", { headers: { "Cache-Control": "no-cache" } });
      const { conversations } = (await response.json()) as { conversations: AssistantSavedConversationDto[] };
      setState({ status: "ready", list: conversations });
    } catch (err) {
      console.warn("Loading saved conversations failed:", err);
      setState((current) => (current.status === "ready" ? current : { status: "error" }));
    }
  }, [api]);

  // Each time it shows: a conversation removed from its own screen is gone from the list.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const savedOn = (iso: string) =>
    t("assistant.savedList.savedOn", { date: new Date(iso).toLocaleDateString(i18n.language, { day: "numeric", month: "short", year: "numeric" }) });

  return (
    <View className="flex-1 bg-canvas">
      <AssistantBackdrop />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: topInset + 12, paddingBottom: insets.bottom + 24, gap: 10 }}
        showsVerticalScrollIndicator={false}
      >
        {state.status === "loading" && (
          <SkeletonGroup label={t("simulationFlow.loading")} className="gap-2.5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={72} radius={20} />
            ))}
          </SkeletonGroup>
        )}
        {state.status === "error" && (
          <ErrorState onRetry={() => void load()} />
        )}
        {state.status === "ready" && state.list.length === 0 && (
          <Text className="py-8 text-center font-sans text-[15px] text-foreground-muted">{t("assistant.savedList.empty")}</Text>
        )}
        {state.status === "ready" &&
          state.list.map((conversation, i) => {
            const title = conversation.title ?? t("assistant.savedList.untitled");
            return (
              <Animated.View key={conversation.id} entering={motion.stagger(Math.min(i, 6), 80, 60)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${title}, ${savedOn(conversation.savedAt)}`}
                  onPress={() => router.push({ pathname: "/assistant-saved/[id]", params: { id: conversation.id } })}
                >
                  {({ pressed }) => (
                    <View
                      className={`flex-row items-center gap-3 rounded-[20px] px-4 py-3.5 ${GLASS_LITE}`}
                      style={{
                        opacity: pressed ? 0.7 : 1,
                        boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.glassSheen, inset: true }],
                      }}
                    >
                      <View className="flex-1">
                        <Text maxFontSizeMultiplier={1.3} numberOfLines={2} className="text-left font-sans-medium text-[15px] leading-[21px] text-heading">
                          {title}
                        </Text>
                        <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[12px] text-foreground-muted">
                          {savedOn(conversation.savedAt)}
                        </Text>
                      </View>
                      <SymbolView
                        name={{ ios: "chevron.right", android: "chevron_right" }}
                        size={13}
                        weight="semibold"
                        tintColor={colors.foregroundMuted}
                        style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
                      />
                    </View>
                  )}
                </Pressable>
              </Animated.View>
            );
          })}
      </ScrollView>
      <AssistantTopBar title={t("assistant.savedList.title")} onBack={() => router.back()} />
    </View>
  );
}
