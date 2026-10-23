import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { Fragment, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { SecondaryButton } from "@/components/simulation-flow/parts";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

const THUMB = 76;

/**
 * Before the free simulation goes on with the chosen face: the face stays the same for the whole
 * simulation (the flow goes one way), and can be changed afterwards from the menu. Confirming
 * continues; "Choose another" closes the sheet. Drawn like the app's other sheets.
 */
export function FaceLockSheet({
  imagePath,
  imageWidth,
  onConfirm,
  onClose,
}: {
  imagePath: string;
  /** The width the tile was loaded at, so the thumbnail comes from the cache. */
  imageWidth: number;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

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
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.duration(200)}
        exiting={reduceMotion ? undefined : FadeOut.duration(180)}
        style={{ position: "absolute", inset: 0, backgroundColor: colors.scrim }}
      >
        <Pressable accessibilityRole="button" accessibilityLabel={t("chooseModel.lockSheet.change")} style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>

      <Animated.View
        entering={reduceMotion ? undefined : SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
        exiting={reduceMotion ? undefined : SlideOutDown.duration(220)}
        style={{ position: "absolute", left: 8, right: 8, bottom: insets.bottom + 8 }}
      >
        <View
          className="items-center rounded-[30px] border border-glass-edge/80 px-6 pb-5 pt-3 dark:border-glass-edge/15"
          style={{
            backgroundColor: colors.glassSolid,
            boxShadow: [{ offsetX: 0, offsetY: -6, blurRadius: 30, spreadDistance: -8, color: colors.glassShadow }],
          }}
        >
          <View className="mb-5 h-1.5 w-10 rounded-full bg-foreground-subtle/40" />

          {/* The chosen face, with a lock: it stays the same through this simulation. */}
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
            className="mt-5 text-center font-display text-[24px] leading-[30px] text-heading"
          >
            {t("chooseModel.lockSheet.title")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-2 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
            {t("chooseModel.lockSheet.body")}
          </Text>

          {/* Where to change it later: a quiet hint, with the menu's icon right after the word "menu"
              (`<icon/>` in the text marks the spot in each language). */}
          <View className="mt-3 flex-row flex-wrap items-center justify-center">
            {t("chooseModel.lockSheet.later")
              .split("<icon/>")
              .map((part, i) => (
                <Fragment key={i}>
                  {i > 0 && (
                    <SymbolView
                      name={{ ios: "line.3.horizontal", android: "menu" }}
                      size={13}
                      tintColor={colors.mark}
                      style={{ marginHorizontal: 4 }}
                    />
                  )}
                  {part.trim() !== "" && (
                    <Text maxFontSizeMultiplier={1.3} className="font-sans text-[13px] leading-[18px] text-foreground-muted">
                      {part.trim()}
                    </Text>
                  )}
                </Fragment>
              ))}
          </View>

          <View className="mt-6 gap-2.5 self-stretch">
            <PrimaryButton label={t("chooseModel.lockSheet.confirm")} onPress={onConfirm} />
            <SecondaryButton label={t("chooseModel.lockSheet.change")} onPress={onClose} />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}
