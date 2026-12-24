import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { FieldError, ProductThumb } from "@/components/market/listing-parts";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { selectionHaptic } from "@/lib/haptics";
import { type OrderDetail, requestReturnSoon, type ReturnRequestInput, useOrder } from "@/lib/marketplace/orders";
import { checkReturnRequest, RETURN_DETAILS_MAX, RETURN_REASONS, type ReturnReason } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/**
 * Asking for a return, a sheet from a delivered order: which products (and how many of each), why,
 * and a few words for the shop. Sending closes the sheet at once; the order page shows the return
 * and an alert says how it went (rule 6).
 */
export default function ReturnOrder() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const { state } = useOrder(ref);

  // One scroll view, first in the sheet (native sheets size and drag by it).
  return (
    <ScrollView className="flex-1 bg-canvas" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 24 }}>
      {state.status === "ready" ? (
        <ReturnForm order={state.data} />
      ) : (
        <SkeletonGroup label={t("market.orders.loading")} className="gap-3">
          <Skeleton height={30} width="60%" />
          <Skeleton height={80} radius={20} className="mt-4" />
          <Skeleton height={220} radius={20} />
        </SkeletonGroup>
      )}
    </ScrollView>
  );
}

function ReturnForm({ order }: { order: OrderDetail }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  // How many of each line go back (0: not this one). A single line starts chosen.
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(order.items.map((item) => [item.id, order.items.length === 1 ? item.quantity : 0])),
  );
  const [reason, setReason] = useState<ReturnReason | null>(null);
  const [details, setDetails] = useState("");
  const [tried, setTried] = useState(false);
  const input = {
    items: order.items.filter((item) => (counts[item.id] ?? 0) > 0).map((item) => ({ orderItemId: item.id, quantity: counts[item.id]! })),
    reason,
    details,
  };
  const check = checkReturnRequest(input, order.items);
  const problem = tried && !check.ok ? check.problem : null;

  const send = () => {
    setTried(true);
    if (!check.ok) return;
    const request: ReturnRequestInput = check.request;
    router.back();
    const id = `return:${order.number}`;
    const submit = () => {
      alerts.success({ id, title: t("market.returns.requested"), message: t("market.returns.requestedBody", { shop: order.shop.name }) });
      requestReturnSoon(api, order, request, (closed) =>
        alerts.error({
          id,
          title: t("market.returns.failedTitle"),
          message: closed ? t("market.returns.closed") : t("market.returns.failed"),
          action: closed ? undefined : { label: t("alerts.retry"), onPress: submit },
        }),
      );
    };
    submit();
  };

  const toggle = (id: string, quantity: number) => {
    selectionHaptic();
    setCounts((current) => ({ ...current, [id]: (current[id] ?? 0) > 0 ? 0 : quantity }));
  };
  const step = (id: string, by: number, max: number) => {
    selectionHaptic();
    setCounts((current) => ({ ...current, [id]: Math.min(max, Math.max(1, (current[id] ?? 0) + by)) }));
  };

  return (
    <>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[26px] leading-[32px] text-heading">
        {t("market.returns.sheetTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {t("market.returns.sheetHint")}
      </Text>

      <Label text={t("market.returns.itemsLabel")} />
      <View className="gap-2">
        {order.items.map((item) => {
          const count = counts[item.id] ?? 0;
          const on = count > 0;
          return (
            <View
              key={item.id}
              className={`rounded-[20px] p-3 ${on ? "" : GLASS_LITE}`}
              style={on ? { backgroundColor: colors.marketBadge, borderWidth: 1.5, borderColor: colors.mark } : undefined}
            >
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${item.name}, ${item.variant}`}
                onPress={() => toggle(item.id, item.quantity)}
                className="flex-row items-center gap-3"
              >
                <ProductThumb imagePath={item.imagePath} icon={item.icon} size={48} />
                <View className="flex-1">
                  <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
                    {item.name}
                  </Text>
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                    {item.brand} · {item.variant} · {t("market.orders.quantity", { count: item.quantity })}
                  </Text>
                </View>
                <View
                  className="h-6 w-6 items-center justify-center rounded-full"
                  style={{ backgroundColor: on ? colors.mark : "transparent", borderWidth: on ? 0 : 1.5, borderColor: colors.foregroundSubtle }}
                >
                  {on && <SymbolView name={{ ios: "checkmark", android: "check" }} size={12} weight="bold" tintColor={colors.onBrand} />}
                </View>
              </Pressable>
              {on && item.quantity > 1 && (
                <View className="mt-2.5 flex-row items-center justify-end gap-3">
                  <Stepper icon="minus" label={t("market.returns.fewer")} disabled={count <= 1} onPress={() => step(item.id, -1, item.quantity)} />
                  <Text maxFontSizeMultiplier={1.2} className="min-w-[64px] text-center font-sans-semibold text-[14px] text-heading">
                    {t("market.returns.quantityOf", { count, total: item.quantity })}
                  </Text>
                  <Stepper icon="plus" label={t("market.returns.more")} disabled={count >= item.quantity} onPress={() => step(item.id, 1, item.quantity)} />
                </View>
              )}
            </View>
          );
        })}
      </View>
      {problem === "items" && <FieldError text={t("market.returns.itemsMissing")} />}

      <Label text={t("market.returns.reasonLabel")} />
      <View accessibilityRole="radiogroup" className="gap-2">
        {RETURN_REASONS.map((option) => {
          const on = reason === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => {
                selectionHaptic();
                setReason(option);
              }}
              className={`min-h-[50px] flex-row items-center gap-3 rounded-[18px] px-4 py-3 ${on ? "" : GLASS_LITE}`}
              style={on ? { backgroundColor: colors.marketBadge, borderWidth: 1.5, borderColor: colors.mark } : undefined}
            >
              <View className="h-5 w-5 items-center justify-center rounded-full" style={{ borderWidth: 1.5, borderColor: on ? colors.mark : colors.foregroundSubtle }}>
                {on && <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors.mark }} />}
              </View>
              <Text maxFontSizeMultiplier={1.3} className={`flex-1 text-left text-[15px] text-heading ${on ? "font-sans-semibold" : "font-sans"}`}>
                {t(`market.returns.reason.${option}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {problem === "reason" && <FieldError text={t("market.returns.reasonMissing")} />}

      <Label text={reason === "other" ? t("market.returns.detailsOtherLabel") : t("market.returns.detailsLabel")} />
      <TextInput
        value={details}
        onChangeText={setDetails}
        placeholder={t("market.returns.detailsPlaceholder")}
        placeholderTextColor={colors.foregroundMuted}
        maxLength={RETURN_DETAILS_MAX}
        multiline
        textAlignVertical="top"
        className={`min-h-[96px] rounded-[18px] px-4 py-3 text-left font-sans text-[15px] leading-[21px] text-heading ${GLASS_LITE}`}
      />
      {problem === "details" && <FieldError text={t("market.returns.detailsMissing")} />}

      <View className="mt-7">
        <PrimaryButton label={t("market.returns.send")} icon={{ ios: "arrow.uturn.backward", android: "undo" }} onPress={send} />
      </View>
    </>
  );
}

function Label({ text }: { text: string }) {
  return (
    <Text maxFontSizeMultiplier={1.2} className="mb-2 mt-5 px-1 text-left font-sans-semibold text-[15px] text-heading">
      {text}
    </Text>
  );
}

function Stepper({ icon, label, disabled, onPress }: { icon: "plus" | "minus"; label: string; disabled: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      className={`h-9 w-9 items-center justify-center rounded-full ${GLASS_LITE}`}
      style={{ opacity: disabled ? 0.4 : 1 }}
    >
      <SymbolView name={{ ios: icon, android: icon === "plus" ? "add" : "remove" }} size={14} weight="semibold" tintColor={colors.mark} />
    </Pressable>
  );
}
