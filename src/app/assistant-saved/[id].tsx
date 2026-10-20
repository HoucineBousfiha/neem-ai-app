import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AssistantBackdrop, AssistantTopBar, useAssistantTopInset } from "@/components/assistant/assistant-chrome";
import { type MessageHandlers, MessageRow } from "@/components/assistant/message-row";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { alertFlowError } from "@/components/simulation-flow/flow-errors";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { ApiError, useApi } from "@/lib/api";
import type { AssistantSavedConversationDetailDto } from "@/lib/assistant-types";

/**
 * One saved conversation, to read again: every message with its cards (simulations open as in
 * History). Nothing can be sent or confirmed from here. It can be removed from the saved list.
 */
export default function SavedConversation() {
  const { t } = useTranslation();
  const api = useApi();
  const insets = useSafeAreaInsets();
  const topInset = useAssistantTopInset();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [state, setState] = useState<
    { status: "loading" } | { status: "error" } | { status: "missing" } | { status: "ready"; conversation: AssistantSavedConversationDetailDto }
  >({ status: "loading" });

  const load = useCallback(async () => {
    try {
      const response = await api(`/api/assistant/conversations/${id}`, { headers: { "Cache-Control": "no-cache" } });
      setState({ status: "ready", conversation: (await response.json()) as AssistantSavedConversationDetailDto });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return setState({ status: "missing" });
      console.warn("Loading the saved conversation failed:", err);
      setState({ status: "error" });
    }
  }, [api, id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const remove = () =>
    Alert.alert(t("assistant.savedList.removeTitle"), t("assistant.savedList.removeBody"), [
      { text: t("assistant.cancel"), style: "cancel" },
      {
        text: t("assistant.savedList.removeConfirm"),
        style: "destructive",
        onPress: async () => {
          // Back to the list at once; it reloads without this conversation.
          router.back();
          try {
            await api(`/api/assistant/conversations/${id}`, { method: "DELETE" });
          } catch (err) {
            alertFlowError(t, err, "assistant-remove-saved");
          }
        },
      },
    ]);

  const handlers: MessageHandlers = {
    readOnly: true,
    onRetry: () => {},
    onConfirm: () => {},
    onCancel: () => {},
    onTyped: () => {},
    onScan: () => router.push("/scan-product"),
    onOpenSimulation: (simulationId, saved) =>
      router.push(
        saved
          ? { pathname: "/simulate/simulation", params: { simulationId, from: "history" } }
          : { pathname: "/simulate/preparing", params: { simulationId } },
      ),
  };

  const title = state.status === "ready" ? (state.conversation.title ?? t("assistant.savedList.untitled")) : t("assistant.savedList.title");

  return (
    <View className="flex-1 bg-canvas">
      <AssistantBackdrop />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: topInset + 12, paddingBottom: insets.bottom + 24, gap: 14 }}
        showsVerticalScrollIndicator={false}
      >
        {state.status === "loading" && (
          <SkeletonGroup label={t("simulationFlow.loading")} className="gap-5">
            <Skeleton width="54%" height={44} radius={20} style={{ alignSelf: "flex-end" }} />
            <Skeleton width="78%" height={88} radius={20} />
          </SkeletonGroup>
        )}
        {(state.status === "error" || state.status === "missing") && (
          <ErrorState
            reason={state.status === "missing" ? "notFound" : "auto"}
            body={state.status === "missing" ? t("assistant.savedList.notFound") : undefined}
            onRetry={() => void load()}
            onBack={() => router.back()}
          />
        )}
        {state.status === "ready" &&
          state.conversation.messages.map((message) => <MessageRow key={message.id} message={message} handlers={handlers} />)}
      </ScrollView>
      <AssistantTopBar
        title={title}
        onBack={() => router.back()}
        end={
          state.status === "ready" ? (
            <GlassIconButton icon={{ ios: "trash", android: "delete" }} label={t("assistant.savedList.remove")} onPress={remove} />
          ) : undefined
        }
      />
    </View>
  );
}
