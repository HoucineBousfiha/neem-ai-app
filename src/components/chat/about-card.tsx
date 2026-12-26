import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/market/listing-parts";
import type { ChatAbout } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const THUMB = 40;

/** The product or the order that goes with the next message, over the field, with a way to leave it out. */
export function AboutCard({ about, onRemove }: { about: ChatAbout; onRemove: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <GlassSurface radius={16} className="flex-row items-center gap-2.5 p-2">
      {about.kind === "product" ? (
        <ProductThumb imagePath={about.imagePath} icon={about.icon} size={THUMB} />
      ) : (
        <View className="items-center justify-center rounded-2xl" style={{ width: THUMB, height: THUMB, backgroundColor: colors.marketBadge }}>
          <SymbolView name={{ ios: "shippingbox", android: "package_2" }} size={18} tintColor={colors.mark} />
        </View>
      )}
      <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-medium text-[14px] leading-[18px] text-heading">
        {about.kind === "product" ? about.name : t("market.chat.order", { number: about.number })}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t("market.chat.removeAbout")} onPress={onRemove} className="h-11 w-11 items-center justify-center active:opacity-50">
        <SymbolView name={{ ios: "xmark", android: "close" }} size={14} weight="semibold" tintColor={colors.foregroundMuted} />
      </Pressable>
    </GlassSurface>
  );
}
