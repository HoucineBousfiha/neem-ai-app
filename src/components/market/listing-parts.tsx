import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Switch, Text, View } from "react-native";

import { Image } from "@/components/app-image";
import { GlassSurface } from "@/components/glass/glass-surface";
import { selectionHaptic } from "@/lib/haptics";
import { imageKitUrl } from "@/lib/imagekit";
import { type ListingState, MAX_STOCK, OFFER_NOTE_MAX, type PriceProblem } from "@/shared/marketplace";
import { TextInput } from "@/components/text-input";
import { useThemeColors } from "@/theme/colors";

import { categoryIcon } from "./category-icon";

/** A product's photo on the stage, or its category glyph when it has none. */
export function ProductThumb({ imagePath, localImage, icon, size }: { imagePath: string | null; localImage?: string; icon: string | null; size: number }) {
  const colors = useThemeColors();
  const uri = localImage ?? (imagePath ? imageKitUrl(imagePath, { width: size }) : null);
  return (
    <View
      className="items-center justify-center overflow-hidden rounded-2xl"
      style={{ width: size, height: size, experimental_backgroundImage: `radial-gradient(ellipse 80% 70% at 50% 35%, ${colors.stage} 0%, ${colors.stageDeep} 100%)` }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} contentFit={localImage ? "cover" : "contain"} accessible={false} />
      ) : (
        <SymbolView name={categoryIcon(icon)} size={size * 0.38} weight="light" tintColor={colors.mark} />
      )}
    </View>
  );
}

/** The product being listed, as a quiet summary at the top of a step. */
export function ProductSummary({ name, brand, imagePath, icon, trailing }: { name: string; brand: string; imagePath: string | null; icon: string | null; trailing?: ReactNode }) {
  return (
    <GlassSurface radius={16} className="flex-row items-center gap-3.5 p-3">
      <ProductThumb imagePath={imagePath} icon={icon} size={56} />
      <View className="flex-1">
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans-medium text-[12px] uppercase tracking-[0.8px] text-foreground-muted">
          {brand}
        </Text>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="mt-0.5 text-left font-sans-semibold text-[16px] leading-[21px] text-heading">
          {name}
        </Text>
      </View>
      {trailing}
    </GlassSurface>
  );
}

const fieldClass = "h-[48px] rounded-2xl border border-input/80 bg-surface/70 px-3.5 text-left font-sans text-body-lg text-foreground dark:bg-surface/50";

/** A labelled amount in MAD, typed as text ("149,50"). */
export function MadField({ label, value, onChange, placeholder, invalid }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; invalid?: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View className="flex-1 gap-1.5">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
        {label}
      </Text>
      <View
        className="h-[48px] flex-row items-center gap-2 rounded-2xl border border-input/80 bg-surface/70 px-3.5 dark:bg-surface/50"
        style={invalid ? { borderColor: colors.danger } : undefined}
      >
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.foregroundSubtle}
          keyboardType="decimal-pad"
          maxLength={10}
          className="h-full min-w-0 flex-1 text-left font-sans text-body-lg text-foreground"
        />
        <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-medium text-[13px] text-foreground-muted">
          {t("market.listing.currency")}
        </Text>
      </View>
    </View>
  );
}

/** Units in stock: minus and plus around a number the seller can also type. */
export function StockStepper({ value, onChange, invalid }: { value: string; onChange: (value: string) => void; invalid?: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const count = /^\d+$/.test(value) ? Number(value) : 0;
  const step = (delta: number) => {
    selectionHaptic();
    onChange(String(Math.min(MAX_STOCK, Math.max(0, count + delta))));
  };
  return (
    <View className="gap-1.5">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
        {t("market.listing.stock")}
      </Text>
      <View className="flex-row items-center gap-2">
        <StepButton icon={{ ios: "minus", android: "remove" }} label={t("market.listing.stockLess")} onPress={() => step(-1)} disabled={count === 0} />
        <TextInput
          accessibilityLabel={t("market.listing.stock")}
          value={value}
          onChangeText={(text) => onChange(text.replace(/[^\d]/g, "").slice(0, 4))}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={colors.foregroundSubtle}
          selectTextOnFocus
          className={`${fieldClass} w-[84px] text-center`}
          style={[{ textAlign: "center" }, invalid ? { borderColor: colors.danger } : null]}
        />
        <StepButton icon={{ ios: "plus", android: "add" }} label={t("market.listing.stockMore")} onPress={() => step(1)} disabled={count >= MAX_STOCK} />
      </View>
    </View>
  );
}

function StepButton({ icon, label, onPress, disabled }: { icon: SymbolViewProps["name"]; label: string; onPress: () => void; disabled: boolean }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
      style={{ backgroundColor: colors.marketSoftButton, opacity: disabled ? 0.45 : 1 }}
    >
      <SymbolView name={icon} size={15} weight="semibold" tintColor={colors.mark} />
    </Pressable>
  );
}

/** One size's price, former price and stock, as typed. */
export type PriceLineDraft = { price: string; compareAtPrice: string; stock: string };

/** Price, "was" price and stock for one size, with the line's error under them. */
export function PriceLineFields({ line, onChange, problem }: { line: PriceLineDraft; onChange: (change: Partial<PriceLineDraft>) => void; problem?: PriceProblem | string }) {
  const { t } = useTranslation();
  return (
    <>
      <View className="flex-row gap-2.5">
        <MadField label={t("market.listing.price")} value={line.price} onChange={(price) => onChange({ price })} placeholder="149" invalid={problem === "price"} />
        <MadField
          label={t("market.listing.compareAt")}
          value={line.compareAtPrice}
          onChange={(compareAtPrice) => onChange({ compareAtPrice })}
          placeholder={t("market.listing.optional")}
          invalid={problem === "compare"}
        />
      </View>
      <View className="mt-3">
        <StockStepper value={line.stock} onChange={(stock) => onChange({ stock })} invalid={problem === "stock"} />
      </View>
      {problem && <FieldError text={t(priceProblemKey(problem))} />}
    </>
  );
}

/** The message for a size's problem code (from the shared listing checks). */
export function priceProblemKey(problem: string) {
  switch (problem) {
    case "price":
      return "market.listing.priceError" as const;
    case "compare":
      return "market.listing.compareError" as const;
    case "stock":
      return "market.listing.stockError" as const;
    case "label":
      return "market.listing.sizeLabelError" as const;
    case "duplicate":
      return "market.listing.sizeDuplicateError" as const;
    default:
      return "market.listing.fixThis" as const;
  }
}

/** "On sale" or paused, and the shop's own note to buyers. */
export function OfferSettings({ live, onLive, note, onNote }: { live: boolean; onLive: (live: boolean) => void; note: string; onNote: (note: string) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <GlassSurface radius={16} className="mt-4 p-4">
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[15px] text-heading">
            {t("market.listing.onSale")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
            {live ? t("market.listing.onSaleHint") : t("market.listing.pausedHint")}
          </Text>
        </View>
        <Switch
          accessibilityLabel={t("market.listing.onSale")}
          value={live}
          onValueChange={(value) => {
            selectionHaptic();
            onLive(value);
          }}
          trackColor={{ true: colors.brand }}
        />
      </View>
      <Text className="mt-4 text-left font-sans-medium text-label-lg text-foreground">{t("market.listing.note")}</Text>
      <TextInput
        accessibilityLabel={t("market.listing.note")}
        value={note}
        onChangeText={onNote}
        placeholder={t("market.listing.notePlaceholder")}
        placeholderTextColor={colors.foregroundMuted}
        multiline
        maxLength={OFFER_NOTE_MAX + 20}
        className="mt-2 min-h-[72px] rounded-2xl border border-input/80 bg-surface/70 px-4 py-3 text-left font-sans text-body-lg text-foreground dark:bg-surface/50"
        style={{ textAlignVertical: "top" }}
      />
    </GlassSurface>
  );
}

export function FieldError({ text }: { text: string }) {
  const colors = useThemeColors();
  return (
    <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mt-1.5 px-1 text-left font-sans-medium text-[13px]" style={{ color: colors.danger }}>
      {text}
    </Text>
  );
}

const STATE_ICON: Record<ListingState, SymbolViewProps["name"]> = {
  live: { ios: "checkmark.circle.fill", android: "check_circle" },
  paused: { ios: "pause.circle", android: "pause_circle" },
  sold_out: { ios: "shippingbox", android: "inventory_2" },
  in_review: { ios: "hourglass", android: "hourglass_top" },
  rejected: { ios: "exclamationmark.bubble", android: "feedback" },
  shop_pending: { ios: "clock", android: "schedule" },
  hidden: { ios: "eye.slash", android: "visibility_off" },
};

/** A listing's state as a small pill: forest when it sells, muted when waiting, red when refused. */
export function ListingStatePill({ state }: { state: ListingState }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const tone = state === "rejected" || state === "hidden" || state === "sold_out" ? colors.danger : state === "live" ? colors.mark : colors.foregroundMuted;
  const soft = state === "live";
  return (
    <View
      className={`flex-row items-center gap-1 self-start rounded-full px-2 py-0.5 ${soft ? "bg-accent/25 dark:bg-accent/40" : ""}`}
      style={soft ? undefined : { backgroundColor: tone === colors.danger ? `${colors.danger}1A` : colors.marketSoftButton }}
    >
      <SymbolView name={STATE_ICON[state]} size={11} tintColor={tone} />
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[11px]" style={{ color: tone }}>
        {t(`market.listing.state.${state}`)}
      </Text>
    </View>
  );
}
