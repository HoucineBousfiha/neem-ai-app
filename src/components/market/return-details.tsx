import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, StyleSheet, Text, View } from "react-native";

import type { ReturnStatus } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

type ReturnInfo = {
  status: ReturnStatus;
  reason: string;
  details: string | null;
  items: { orderItemId: string; quantity: number }[];
  shopNote: string | null;
  adminNote: string | null;
};

const ICONS: Record<ReturnStatus, SymbolViewProps["name"]> = {
  requested: { ios: "arrow.uturn.backward.circle", android: "assignment_return" },
  accepted: { ios: "checkmark.circle", android: "check_circle" },
  refused: { ios: "xmark.circle", android: "cancel" },
  disputed: { ios: "scale.3d", android: "gavel" },
  resolved_buyer: { ios: "checkmark.seal", android: "verified" },
  resolved_shop: { ios: "checkmark.seal", android: "verified" },
  refunded: { ios: "banknote", android: "payments" },
};

/** Statuses that ended against the one reading (a refusal): drawn in the warning colour. */
const WARNING: readonly ReturnStatus[] = ["refused"];

/** A return's status as a small pill (the order lists and the return cards). */
export function ReturnStatusPill({ status }: { status: ReturnStatus }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const tint = WARNING.includes(status) ? colors.alertWarning : colors.mark;
  return (
    <View className="flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1" style={{ backgroundColor: `${tint}1F` }}>
      <SymbolView name={ICONS[status]} size={12} tintColor={tint} />
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px]" style={{ color: tint }}>
        {t(`market.returns.status.${status}`)}
      </Text>
    </View>
  );
}

/**
 * What a return is about, for the buyer and the shop alike: its status and what it means now
 * (`explain`), the products sent back, the reason and the buyer's words, then the shop's answer and
 * Neem's decision when there are some.
 */
export function ReturnDetails({
  info,
  explain,
  items,
  shopNoteLabel,
  detailsLabel,
}: {
  info: ReturnInfo;
  explain: string;
  /** The order's lines, to name what is sent back. */
  items: { id: string; name: string; variant: string }[];
  /** How the shop's answer is introduced ("Pharma Nour’s answer" for the buyer, "Your answer" for the shop). */
  shopNoteLabel: string;
  /** How the buyer's words are introduced ("The buyer says" for the shop; none for the buyer). */
  detailsLabel?: string;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const sent = info.items.flatMap((item) => {
    const line = items.find((candidate) => candidate.id === item.orderItemId);
    return line ? [`${line.name} · ${line.variant} · ${t("market.orders.quantity", { count: item.quantity })}`] : [];
  });
  const note = (label: string, text: string) => (
    <View className="mt-3 rounded-[16px] px-3.5 py-3" style={{ backgroundColor: colors.marketBadge }}>
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px] text-foreground-muted">
        {label}
      </Text>
      <Text selectable maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] leading-[20px] text-foreground">
        {text}
      </Text>
    </View>
  );
  return (
    <View>
      <ReturnStatusPill status={info.status} />
      <Text maxFontSizeMultiplier={1.3} className="mt-2.5 text-left font-sans text-[15px] leading-[22px] text-foreground">
        {explain}
      </Text>
      <View className="my-3.5 bg-border" style={{ height: StyleSheet.hairlineWidth }} />
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px] text-foreground-muted">
        {t("market.returns.itemsSent")}
      </Text>
      {sent.map((line) => (
        <Text key={line} maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-heading">
          {line}
        </Text>
      ))}
      <Text maxFontSizeMultiplier={1.3} className="mt-2.5 text-left font-sans-medium text-[14px] text-heading">
        {t(`market.returns.reason.${info.reason}`, { defaultValue: info.reason })}
      </Text>
      {info.details && (
        <Text selectable maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
          {detailsLabel ? `${detailsLabel}: ` : ""}
          {/* Curly quotes come out reversed around Latin text in right-to-left lines. */}
          {I18nManager.isRTL ? info.details : `“${info.details}”`}
        </Text>
      )}
      {info.shopNote && note(shopNoteLabel, info.shopNote)}
      {info.adminNote && note(t("market.returns.adminNote"), info.adminNote)}
    </View>
  );
}
