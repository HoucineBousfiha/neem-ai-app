import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

type Props = {
  imagePath: string;
  width: number;
  height: number;
  selected: boolean;
  label: string;
  onPress: () => void;
};

/** Portrait tile; the selected one gets a forest ring and a check badge at the bottom end corner. */
export function FaceModelCard({ imagePath, width, height, selected, label, onPress }: Props) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          className={`overflow-hidden rounded-[15px] ${selected ? "border-[2.5px] border-brand p-[3px] dark:border-mark" : ""}`}
          style={{ width, height, transform: [{ scale: pressed ? 0.97 : 1 }] }}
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
          {selected && (
            <View className="absolute bottom-[7px] end-[7px] h-[30px] w-[30px] items-center justify-center rounded-full border-2 border-canvas bg-brand">
              <SymbolView
                name={{ ios: "checkmark", android: "check" }}
                size={14}
                weight="bold"
                tintColor={colors.onBrand}
              />
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}
