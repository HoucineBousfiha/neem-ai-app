import { useUser } from "@clerk/expo";
import * as ImagePicker from "expo-image-picker";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { ActionSheetIOS, Alert, Platform, Pressable } from "react-native";
import Animated from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { alerts } from "@/lib/alerts";
import { savePhoto, usePendingProfile } from "@/lib/profile-edits";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

import { UserAvatar } from "./user-avatar";

/**
 * The avatar with a camera badge: tapping it offers to choose a new photo or remove the current
 * one. The change shows at once and uploads behind it (instant buttons); a failure puts the old
 * photo back and says so.
 */
export function AvatarEditor({ size }: { size: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { user } = useUser();
  const pending = usePendingProfile();
  const press = usePressScale(0.95);
  const hasPhoto = pending.image !== undefined ? pending.image !== null : !!user?.hasImage;

  const choose = async () => {
    if (!user) return;
    try {
      // The system photo picker: no library permission needed, square crop for the round avatar.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });
      const asset = result.canceled ? null : result.assets[0];
      if (!asset?.base64) return;
      if (!(await savePhoto(user, { uri: asset.uri, base64: asset.base64 }))) alerts.error({ id: "avatar", title: t("editProfile.photoFailed") });
    } catch (err) {
      console.warn("Choosing a profile photo failed:", err);
      alerts.error({ id: "avatar", title: t("editProfile.photoFailed") });
    }
  };

  const remove = async () => {
    if (user && !(await savePhoto(user, null))) alerts.error({ id: "avatar", title: t("editProfile.photoFailed") });
  };

  const open = () => {
    const options = [t("editProfile.choosePhoto"), ...(hasPhoto ? [t("editProfile.removePhoto")] : []), t("editProfile.cancel")];
    const run = (index: number) => {
      if (index === 0) void choose();
      else if (hasPhoto && index === 1) void remove();
    };
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: hasPhoto ? 1 : undefined, title: t("editProfile.photoTitle") },
        run,
      );
    } else {
      Alert.alert(t("editProfile.photoTitle"), undefined, [
        { text: options[0], onPress: () => run(0) },
        ...(hasPhoto ? [{ text: options[1], style: "destructive" as const, onPress: () => run(1) }] : []),
        { text: t("editProfile.cancel"), style: "cancel" as const },
      ]);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("editProfile.changePhoto")}
      onPress={open}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={press.style}>
        <GlassSurface radius={size / 2 + 3} elevated={false} style={{ padding: 3 }}>
          <UserAvatar size={size} />
        </GlassSurface>
        {/* Camera badge at the bottom end corner. */}
        <GlassSurface
          radius={15}
          className="absolute bottom-0 end-0 h-[30px] w-[30px] items-center justify-center"
        >
          <SymbolView name={{ ios: "camera.fill", android: "photo_camera" }} size={14} tintColor={colors.mark} />
        </GlassSurface>
      </Animated.View>
    </Pressable>
  );
}
