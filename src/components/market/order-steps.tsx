import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import type { OrderStatus } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

export const ORDER_STEPS = ["placed", "confirmed", "shipped", "delivered"] as const satisfies readonly OrderStatus[];

export type OrderStep = { status: OrderStatus; done: boolean; /** Its date, or what to expect. */ note?: string | null };

/**
 * An order's progress, from placed to delivered: the website's timeline (`OrderSteps` in
 * website/components/market/order-steps.tsx). A check on what's done, a dot on what comes next;
 * `ended`: the last step is how the order closed.
 */
export function OrderSteps({ steps, current, ended = false }: { steps: OrderStep[]; current: OrderStatus; ended?: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const next = steps.findIndex((step) => !step.done);
  return (
    <View>
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        const stop = ended && last;
        const filled = step.done && !stop;
        return (
          <View
            key={step.status}
            accessible
            accessibilityState={{ checked: step.done, selected: step.status === current }}
            className="flex-row gap-3"
          >
            <View className="w-7 items-center">
              <View
                className="h-7 w-7 items-center justify-center rounded-full"
                style={{
                  backgroundColor: filled ? colors.brand : "transparent",
                  borderWidth: filled ? 0 : 1.5,
                  borderColor: stop ? colors.danger : index === next ? colors.mark : colors.searchFieldEdge,
                }}
              >
                {filled || stop ? (
                  <SymbolView
                    name={stop ? { ios: "xmark", android: "close" } : { ios: "checkmark", android: "check" }}
                    size={12}
                    weight="bold"
                    tintColor={stop ? colors.danger : colors.onBrand}
                  />
                ) : index === next ? (
                  <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors.mark }} />
                ) : null}
              </View>
              {!last && (
                <View className="my-1 w-[2px] flex-1 rounded-full" style={{ minHeight: 14, backgroundColor: steps[index + 1]?.done ? colors.mark : colors.searchFieldEdge }} />
              )}
            </View>
            <View className={`flex-1 pt-1 ${last ? "" : "pb-3.5"}`}>
              <Text
                maxFontSizeMultiplier={1.3}
                className={`text-left text-[15px] leading-5 ${step.status === current || index === next ? "font-sans-semibold" : "font-sans"}`}
                style={{ color: stop ? colors.danger : step.done || index === next ? colors.heading : colors.foregroundMuted }}
              >
                {t(`market.orders.step.${step.status}`)}
              </Text>
              {step.note ? (
                <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                  {step.note}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
