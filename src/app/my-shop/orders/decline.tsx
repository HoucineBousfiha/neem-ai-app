import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { FieldError } from "@/components/market/listing-parts";
import { useApi } from "@/lib/api";
import { selectionHaptic } from "@/lib/haptics";
import { moveShopOrder } from "@/lib/marketplace/shop-orders";
import { checkDecline, DECLINE_NOTE_MAX, SHOP_DECLINE_REASONS, type ShopDeclineReason } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/**
 * Turning an order down (placed) or cancelling it (confirmed), a sheet from the order page: the
 * reason (kept on the order; "Another reason" needs a few words) and an optional note for its
 * history. Confirming closes the sheet at once; the order page shows the change and an alert.
 */
export default function DeclineOrder() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const { number, to } = useLocalSearchParams<{ number?: string; to?: string }>();
  const move = to === "cancelled" ? "cancelled" : "rejected";
  const [reason, setReason] = useState<ShopDeclineReason | null>(null);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const check = checkDecline(move, reason, note);
  const problem = tried && !check.ok ? check.problem : null;

  const confirm = () => {
    setTried(true);
    if (!number || !check.ok || !check.reason) return;
    router.back();
    moveShopOrder(api, number, move, { reason: check.reason, note: check.note ?? "" });
  };

  // One scroll view, first in the sheet (native sheets size and drag by it).
  return (
    <ScrollView className="flex-1 bg-canvas" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 24 }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[26px] leading-[32px] text-heading">
        {move === "cancelled" ? t("market.sellerOrders.cancelTitle") : t("market.sellerOrders.rejectTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {t("market.sellerOrders.reasonHint")}
      </Text>

      <View accessibilityRole="radiogroup" className="mt-5 gap-2">
        {SHOP_DECLINE_REASONS.map((option) => {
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
              className={`min-h-[52px] flex-row items-center gap-3 rounded-[18px] px-4 py-3 ${on ? "" : GLASS_LITE}`}
              style={on ? { backgroundColor: colors.marketBadge, borderWidth: 1.5, borderColor: colors.mark } : undefined}
            >
              <View
                className="h-5 w-5 items-center justify-center rounded-full"
                style={{ borderWidth: 1.5, borderColor: on ? colors.mark : colors.foregroundSubtle }}
              >
                {on && <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors.mark }} />}
              </View>
              <Text maxFontSizeMultiplier={1.3} className={`flex-1 text-left text-[15px] text-heading ${on ? "font-sans-semibold" : "font-sans"}`}>
                {t(`market.sellerOrders.reason.${option}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {problem === "reason" && <FieldError text={t("market.sellerOrders.reasonMissing")} />}

      <Text maxFontSizeMultiplier={1.2} className="mt-5 px-1 text-left font-sans-medium text-[14px] text-heading">
        {reason === "other" ? t("market.sellerOrders.noteOtherLabel") : t("market.sellerOrders.noteLabel")}
      </Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={t("market.sellerOrders.notePlaceholder")}
        placeholderTextColor={colors.foregroundMuted}
        maxLength={DECLINE_NOTE_MAX}
        multiline
        textAlignVertical="top"
        className={`mt-2 min-h-[92px] rounded-[18px] px-4 py-3 text-left font-sans text-[15px] text-heading ${GLASS_LITE}`}
      />
      {problem === "note" && <FieldError text={t("market.sellerOrders.noteMissing")} />}

      <Pressable
        accessibilityRole="button"
        onPress={confirm}
        className="mt-7 h-[52px] flex-row items-center justify-center gap-2 rounded-full active:opacity-80"
        style={{ backgroundColor: colors.alertError }}
      >
        <SymbolView name={{ ios: "xmark", android: "close" }} size={15} weight="semibold" tintColor={colors.onBrand} />
        <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[16px] text-on-brand">
          {move === "cancelled" ? t("market.sellerOrders.confirmCancel") : t("market.sellerOrders.confirmReject")}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
