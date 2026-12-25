import type { ImageSource } from "expo-image";
import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Modal, Pressable, Text, useWindowDimensions, View, type GestureResponderEvent } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { useThemeColors } from "@/theme/colors";

// The face model portraits are 1094×1438 (the personalized face has the same framing).
const PORTRAIT_ASPECT = 1438 / 1094;
const HANDLE = 38;
const A11Y_STEP = 0.1;

/**
 * Small round "compare" control next to the eye: opens the original face against the user's
 * version. Frosted (GLASS_LITE), like the eye.
 */
export function CompareButton({ label, onPress, size = 32 }: { label: string; onPress: () => void; size?: number }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress}>
      {({ pressed }) => (
        <View
          className={`items-center justify-center rounded-full ${GLASS_LITE}`}
          style={{ width: size, height: size, transform: [{ scale: pressed ? 0.92 : 1 }] }}
        >
          <SymbolView
            name={{ ios: "square.split.2x1", android: "compare" }}
            size={Math.round(size * 0.5)}
            weight="semibold"
            tintColor={colors.heading}
          />
        </View>
      )}
    </Pressable>
  );
}

/**
 * The original face model photo against the user's version (the same face with their described
 * skin), full screen over the forest scrim. The original is on the start side of the divider,
 * so in Arabic it reads from the right; drag anywhere on the photo to move the divider.
 */
export function FaceCompare({
  visible,
  original,
  personalized,
  onClose,
}: {
  visible: boolean;
  original: ImageSource | null;
  personalized: ImageSource | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const rtl = I18nManager.isRTL;

  const maxHeight = viewport.height - insets.top - insets.bottom - 150;
  const width = Math.min(viewport.width - 32, maxHeight / PORTRAIT_ASPECT);
  const height = width * PORTRAIT_ASPECT;

  // Share of the photo showing the original, from the start edge.
  const split = useSharedValue(0.5);
  const [percent, setPercent] = useState(50);
  const setSplit = (value: number) => {
    const clamped = Math.min(0.95, Math.max(0.05, value));
    split.value = clamped;
    setPercent(Math.round(clamped * 100));
  };
  const follow = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.locationX / width;
    setSplit(rtl ? 1 - x : x);
  };

  // Physical sides: the start edge is the left in English and French, the right in Arabic.
  const side = rtl ? "right" : "left";
  const clipStyle = useAnimatedStyle(() => ({ width: split.value * width }));
  const lineStyle = useAnimatedStyle(() => ({ [side]: split.value * width - 1 }));
  const handleStyle = useAnimatedStyle(() => ({ [side]: split.value * width - HANDLE / 2 }));

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.forestDeep }} accessibilityViewIsModal>
        <Pressable accessibilityRole="button" accessibilityLabel={t("scanProduct.close")} style={{ position: "absolute", inset: 0 }} onPress={onClose} />

        <View className="flex-1 items-center justify-center" pointerEvents="box-none">
          {visible && original && personalized && (
            <Animated.View
              entering={reduceMotion ? undefined : ZoomIn.duration(260).withInitialValues({ transform: [{ scale: 0.94 }] })}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={t("skinProfile.compareLabel")}
              accessibilityValue={{ text: t("skinProfile.compareValue", { percent }) }}
              accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
              onAccessibilityAction={(e) => setSplit(split.value + (e.nativeEvent.actionName === "increment" ? A11Y_STEP : -A11Y_STEP))}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderGrant={follow}
              onResponderMove={follow}
              onResponderTerminationRequest={() => false}
              className="overflow-hidden rounded-[28px] border border-on-photo/25"
              style={{
                width,
                height,
                boxShadow: [{ offsetX: 0, offsetY: 18, blurRadius: 40, spreadDistance: -12, color: colors.photoShadow }],
              }}
            >
              {/* Touches land on the frame itself, so locationX is measured from its edge. */}
              <View pointerEvents="none" style={{ flex: 1 }}>
                <Image source={personalized} style={{ width, height }} contentFit="cover" cachePolicy="memory-disk" />
                <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, [side]: 0, overflow: "hidden" }, clipStyle]}>
                  <Image source={original} style={{ position: "absolute", top: 0, [side]: 0, width, height }} contentFit="cover" cachePolicy="memory-disk" />
                </Animated.View>
                <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, width: 2, backgroundColor: colors.onPhoto }, lineStyle]} />
                <Animated.View
                  className={`absolute items-center justify-center rounded-full ${GLASS_LITE}`}
                  style={[{ top: height / 2 - HANDLE / 2, width: HANDLE, height: HANDLE }, handleStyle]}
                >
                  <SymbolView name={{ ios: "arrow.left.and.right", android: "swap_horiz" }} size={17} weight="semibold" tintColor={colors.heading} />
                </Animated.View>

                {/* Which side is which, pinned to the top corners. */}
                <View className="absolute inset-x-0 top-4 flex-row justify-between px-4">
                  <View className={`h-8 justify-center rounded-full px-3.5 ${GLASS_LITE}`}>
                    <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[13px] text-heading">
                      {t("skinProfile.original")}
                    </Text>
                  </View>
                  <View className={`h-8 justify-center rounded-full px-3.5 ${GLASS_LITE}`}>
                    <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[13px] text-heading">
                      {t("skinProfile.yourSkin")}
                    </Text>
                  </View>
                </View>
              </View>
            </Animated.View>
          )}
          <Text maxFontSizeMultiplier={1.3} className="mt-4 text-center font-sans text-[13px] text-on-photo/80" pointerEvents="none">
            {t("skinProfile.compareHint")}
          </Text>
        </View>

        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(200).delay(80)}
          style={{ position: "absolute", top: insets.top + 8, end: 18 }}
        >
          <GlassIconButton icon={{ ios: "xmark", android: "close" }} label={t("scanProduct.close")} onPress={onClose} />
        </Animated.View>
      </View>
    </Modal>
  );
}
