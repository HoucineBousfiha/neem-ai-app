import type { ImageSource } from "expo-image";
import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, useReducedMotion, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

// The face model portraits are 1094×1438.
const PORTRAIT_ASPECT = 1438 / 1094;

/**
 * Small round "eye" control over a face photo: opens the whole portrait. Frosted (GLASS_LITE)
 * rather than native glass, since it repeats on every card of the picker.
 */
export function PreviewEyeButton({ label, onPress, size = 32 }: { label: string; onPress: () => void; size?: number }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress}>
      {({ pressed }) => (
        <View
          className={`items-center justify-center rounded-full ${GLASS_LITE}`}
          style={{ width: size, height: size, transform: [{ scale: pressed ? 0.92 : 1 }] }}
        >
          <SymbolView name={{ ios: "eye", android: "visibility" }} size={Math.round(size * 0.5)} weight="semibold" tintColor={colors.heading} />
        </View>
      )}
    </Pressable>
  );
}

/**
 * The full face portrait over a dark forest scrim: tap anywhere or the close button to return.
 * The photo is shown whole (not cropped) so the user sees exactly the face the simulation will
 * use. `imagePath` is a face model photo; `source` any other image (the user's personalized face).
 */
export function FacePreview({
  imagePath,
  source,
  label,
  onClose,
}: {
  imagePath?: string | null;
  source?: ImageSource | null;
  label: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  // As large as fits between the close button and the bottom edge.
  const maxHeight = viewport.height - insets.top - insets.bottom - 120;
  const width = Math.min(viewport.width - 32, maxHeight / PORTRAIT_ASPECT);
  const height = width * PORTRAIT_ASPECT;

  return (
    <Modal visible={!!(imagePath || source)} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.forestDeep }} accessibilityViewIsModal>
        <Pressable accessibilityRole="button" accessibilityLabel={t("scanProduct.close")} style={{ position: "absolute", inset: 0 }} onPress={onClose} />

        <View className="flex-1 items-center justify-center" pointerEvents="box-none">
          {(imagePath || source) && (
            <Animated.View
              entering={reduceMotion ? undefined : ZoomIn.duration(260).withInitialValues({ transform: [{ scale: 0.94 }] })}
              className="overflow-hidden rounded-[28px] border border-on-photo/25"
              style={{
                width,
                height,
                boxShadow: [{ offsetX: 0, offsetY: 18, blurRadius: 40, spreadDistance: -12, color: colors.photoShadow }],
              }}
            >
              <Image
                source={source ?? remoteImages.faceModel(imagePath!, width)}
                accessibilityLabel={label}
                style={{ flex: 1 }}
                contentFit="cover"
                transition={200}
                cachePolicy="memory-disk"
              />
            </Animated.View>
          )}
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
