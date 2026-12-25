import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { RiseIn } from "@/components/motion/rise-in";
import { SecondaryButton } from "@/components/simulation-flow/parts";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

const THUMB = 76;

/**
 * Saving another face without Plus, once the skin is described: showing that skin on a new face is
 * a Neem Plus feature, so the free simulation's face keeps it. "Get Neem Plus" opens the paywall;
 * "Keep my face" (or the backdrop, or Android back) closes the sheet. Drawn like the app's other
 * sheets, with RiseIn: this page can open as an iOS sheet over the scan camera.
 */
export function FacePlusSheet({
  imagePath,
  imageWidth,
  onUpgrade,
  onClose,
}: {
  /** The face the user picked. */
  imagePath: string;
  /** The width the tile was loaded at, so the thumbnail comes from the cache. */
  imageWidth: number;
  onUpgrade: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  // Android back closes the sheet, not the screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <View style={{ position: "absolute", inset: 0, zIndex: 50 }} accessibilityViewIsModal>
      <RiseIn distance={0} style={{ position: "absolute", inset: 0, backgroundColor: colors.scrim }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("faceModel.plusSheet.keep")} style={{ flex: 1 }} onPress={onClose} />
      </RiseIn>

      <RiseIn distance={48} style={{ position: "absolute", left: 8, right: 8, bottom: insets.bottom + 8 }}>
        <View
          className="items-center rounded-[30px] border border-glass-edge/80 px-6 pb-5 pt-3 dark:border-glass-edge/15"
          style={{
            backgroundColor: colors.glassSolid,
            boxShadow: [{ offsetX: 0, offsetY: -6, blurRadius: 30, spreadDistance: -8, color: colors.glassShadow }],
          }}
        >
          <View className="mb-5 h-1.5 w-10 rounded-full bg-foreground-subtle/40" />

          {/* The face picked, with a lock: the skin goes on it with Plus. */}
          <View style={{ width: THUMB, height: THUMB }}>
            <View className={`flex-1 overflow-hidden rounded-[24px] ${GLASS_LITE}`}>
              <Image
                source={remoteImages.faceModel(imagePath, imageWidth)}
                style={{ flex: 1 }}
                contentFit="cover"
                cachePolicy="memory-disk"
                accessibilityIgnoresInvertColors
              />
            </View>
            <View className="absolute -bottom-1.5 -end-1.5 h-[30px] w-[30px] items-center justify-center rounded-full border-2 border-canvas bg-brand">
              <SymbolView name={{ ios: "lock.fill", android: "lock" }} size={13} tintColor={colors.onBrand} />
            </View>
          </View>

          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            className="mt-5 text-center font-sans-semibold text-[20px] leading-[26px] text-heading"
          >
            {t("faceModel.plusSheet.title")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-2 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
            {t("faceModel.plusSheet.body")}
          </Text>

          <View className="mt-6 gap-2.5 self-stretch">
            <PrimaryButton label={t("faceModel.plusSheet.upgrade")} onPress={onUpgrade} />
            <SecondaryButton label={t("faceModel.plusSheet.keep")} onPress={onClose} />
          </View>
        </View>
      </RiseIn>
    </View>
  );
}
