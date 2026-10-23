import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import Animated from "react-native-reanimated";

import { PreviewEyeButton } from "@/components/free-simulation/face-preview";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";
import { useMotion, usePressScale } from "@/theme/motion";

type Props = {
  imagePath: string;
  width: number;
  height: number;
  selected: boolean;
  label: string;
  onPress: () => void;
  /** Opens the whole portrait (the eye at the bottom end corner). */
  onPreview: () => void;
};

/**
 * Portrait tile: an eye at the bottom end corner opens the whole photo; the selected tile gets a
 * forest ring and a check badge at the top end corner.
 */
export function FaceModelCard({ imagePath, width, height, selected, label, onPress, onPreview }: Props) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const press = usePressScale(0.96);

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected }}
      // The eye isn't reachable inside the tile with a screen reader, so it is an action here.
      accessibilityActions={[{ name: "preview", label: t("chooseModel.preview") }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === "preview" && onPreview()}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View
        className={`overflow-hidden rounded-[15px] ${selected ? "border-[2.5px] border-brand p-[3px] dark:border-mark" : ""}`}
        style={[{ width, height }, press.style]}
      >
        <View className={`flex-1 overflow-hidden bg-surface-muted ${selected ? "rounded-[10px]" : ""}`}>
          <Image
            source={remoteImages.faceModel(imagePath, width)}
            style={{ flex: 1 }}
            contentFit="cover"
            transition={180}
            cachePolicy="memory-disk"
          />
        </View>
        <View className="absolute bottom-[7px] end-[7px]">
          <PreviewEyeButton label={t("chooseModel.preview")} onPress={onPreview} size={30} />
        </View>
        {selected && (
          <Animated.View
            entering={motion.pop()}
            className="absolute end-[7px] top-[7px] h-[30px] w-[30px] items-center justify-center rounded-full border-2 border-canvas bg-brand"
          >
            <SymbolView
              name={{ ios: "checkmark", android: "check" }}
              size={14}
              weight="bold"
              tintColor={colors.onBrand}
            />
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}
