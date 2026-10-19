import type { TFunction } from "i18next";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, Text, View } from "react-native";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { PulseDots } from "@/components/skeleton/skeleton";
import { flowErrorMessage } from "@/components/simulation-flow/flow-errors";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { ApiError } from "@/lib/api";
import type { AssistantActionDto } from "@/lib/assistant";
import { useThemeColors } from "@/theme/colors";

const ICONS: Record<AssistantActionDto["kind"], SymbolViewProps["name"]> = {
  start_simulation: { ios: "sparkles", android: "auto_awesome" },
  pause_routine: { ios: "pause.circle", android: "pause_circle" },
  resume_routine: { ios: "play.circle", android: "play_circle" },
  complete_task: { ios: "checkmark.circle", android: "check_circle" },
};

const TITLES = {
  start_simulation: "assistant.action.startSimulation",
  pause_routine: "assistant.action.pauseRoutine",
  resume_routine: "assistant.action.resumeRoutine",
  complete_task: "assistant.action.completeTask",
} as const;

const OWN_ERRORS = ["profile_not_confirmed", "plus_required", "not_due", "not_found", "invalid_scan"] as const;

/** The message for an action's error code: the simulation flow's wording where it has one. */
function errorMessage(t: TFunction, code: string | null) {
  const own = OWN_ERRORS.find((c) => c === code);
  if (own) return t(`assistant.action.errors.${own}`);
  return t(flowErrorMessage(new ApiError(code ?? "", 422, code)));
}

/**
 * Something the assistant offered to do, waiting for the user: what it is, the product it's for,
 * Confirm (the forest call to action, small, inside the card) and Not now. Then its state, from the
 * server: working on it (pulsing dots, never on the button), done (with the way on), failed (why,
 * and try again), cancelled or expired.
 */
export function ActionCard({
  action,
  onConfirm,
  onCancel,
  onOpenSimulation,
  readOnly = false,
}: {
  action: AssistantActionDto;
  /** A saved conversation looked back on: an offer still open shows no buttons. */
  readOnly?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onOpenSimulation: (simulationId: string) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { input, status } = action;
  const product = [input.productBrand, input.productName].filter(Boolean).join(" ");
  const slot = input.kind === "complete_task" ? t(`schedule.${input.slot}`).toLocaleLowerCase() : "";
  const body =
    input.kind === "start_simulation"
      ? t("assistant.action.startSimulationBody")
      : input.kind === "complete_task"
        ? t("assistant.action.completeTaskBody", { slot })
        : t(input.kind === "pause_routine" ? "assistant.action.pauseRoutineBody" : "assistant.action.resumeRoutineBody");
  const settled = status === "cancelled" || status === "expired";

  return (
    <GlassSurface radius={24} elevated={false} className="px-4 pb-4 pt-4" style={{ opacity: settled ? 0.7 : 1 }}>
      <View className="flex-row items-start gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-full bg-accent/25 dark:bg-accent/35">
          <SymbolView name={ICONS[action.kind]} size={19} tintColor={colors.mark} />
        </View>
        <View className="flex-1">
          <Text maxFontSizeMultiplier={1.25} className="text-left font-display text-[18px] leading-[23px] text-heading">
            {t(TITLES[action.kind])}
          </Text>
          {!!product && (
            <Text maxFontSizeMultiplier={1.3} numberOfLines={2} className="mt-0.5 text-left font-sans-medium text-[14px] leading-[19px] text-heading">
              {product}
            </Text>
          )}
          <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
            {body}
          </Text>
        </View>
      </View>

      <View className="mt-4">
        {status === "proposed" && !readOnly && (
          <View className="flex-row flex-wrap items-center gap-2">
            <PrimaryButton compact label={t("assistant.action.confirm")} onPress={onConfirm} icon={{ ios: "checkmark", android: "check" }} />
            <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={6} className="h-10 justify-center px-3">
              {({ pressed }) => (
                <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[15px] text-foreground-muted" style={{ opacity: pressed ? 0.5 : 1 }}>
                  {t("assistant.action.notNow")}
                </Text>
              )}
            </Pressable>
          </View>
        )}

        {status === "running" && (
          <View accessibilityLiveRegion="polite" className="h-10 flex-row items-center gap-2.5">
            <PulseDots />
            <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[14px] text-foreground-muted">
              {t("assistant.action.running")}
            </Text>
          </View>
        )}

        {status === "completed" && (
          <View accessibilityLiveRegion="polite" className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="h-10 flex-row items-center gap-2">
              <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={18} tintColor={colors.mark} />
              <Text maxFontSizeMultiplier={1.3} className="font-sans-semibold text-[14px] text-heading">
                {t(`assistant.action.done.${action.kind}`)}
              </Text>
            </View>
            {action.simulationId && (
              <CardLink label={t("assistant.action.follow")} onPress={() => onOpenSimulation(action.simulationId!)} />
            )}
          </View>
        )}

        {status === "failed" && (
          <View accessibilityLiveRegion="polite">
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[19px] text-heading">
              {errorMessage(t, action.errorCode)}
            </Text>
            <View className="mt-2 flex-row flex-wrap items-center gap-2">
              {action.errorCode === "simulation_in_progress" && action.simulationId ? (
                <CardLink label={t("assistant.action.openSimulation")} onPress={() => onOpenSimulation(action.simulationId!)} />
              ) : (
                <CardLink label={t("assistant.action.tryAgain")} onPress={onConfirm} />
              )}
            </View>
          </View>
        )}

        {status === "cancelled" && (
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[14px] text-foreground-muted">
            {t("assistant.action.cancelled")}
          </Text>
        )}
        {status === "expired" && (
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
            {t("assistant.action.expired")}
          </Text>
        )}
      </View>
    </GlassSurface>
  );
}

/** A small secondary capsule inside a card (Open, Try again). */
export function CardLink({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={4}>
      {({ pressed }) => (
        <View
          className={`h-10 flex-row items-center gap-1.5 rounded-full px-4 ${GLASS_LITE}`}
          style={{ opacity: pressed ? 0.7 : 1 }}
        >
          <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[14px] text-heading">
            {label}
          </Text>
          <SymbolView name={{ ios: "arrow.up.forward", android: "open_in_new" }} size={12}
            weight="semibold"
            tintColor={colors.mark}
            style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
          />
        </View>
      )}
    </Pressable>
  );
}
