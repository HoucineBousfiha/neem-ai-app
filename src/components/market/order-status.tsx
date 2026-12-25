import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import type { OrderStatus } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

export const STATUS_ICONS: Record<OrderStatus, SymbolViewProps["name"]> = {
  placed: { ios: "clock", android: "schedule" },
  confirmed: { ios: "checkmark.circle", android: "check_circle" },
  shipped: { ios: "shippingbox", android: "local_shipping" },
  delivered: { ios: "house", android: "home" },
  cancelled: { ios: "xmark.circle", android: "cancel" },
  rejected: { ios: "xmark.circle", android: "cancel" },
  returned: { ios: "arrow.uturn.backward.circle", android: "assignment_return" },
};

/** Closed without reaching the buyer (or sent back): shown quieter. */
export const isClosed = (status: OrderStatus) => status === "cancelled" || status === "rejected" || status === "returned";

/** An order's status as a small pill: sage while it's on its way to the buyer, quiet once closed. */
export function OrderStatusPill({ status }: { status: OrderStatus }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const closed = isClosed(status);
  const tint = closed ? colors.foregroundMuted : colors.mark;
  return (
    <View
      className={`flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1 ${closed ? GLASS_LITE : ""}`}
      style={closed ? undefined : { backgroundColor: colors.marketBadge }}
    >
      <SymbolView name={STATUS_ICONS[status]} size={12} tintColor={tint} />
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px]" style={{ color: tint }}>
        {t(`market.orders.status.${status}`)}
      </Text>
    </View>
  );
}
