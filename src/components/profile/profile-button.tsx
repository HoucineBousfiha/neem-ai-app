import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { UserAvatar } from "./user-avatar";

/** Avatar at the top end of signed-in screens; opens the profile sheet. */
export function ProfileButton() {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("profile.open")}
      hitSlop={8}
      onPress={() => router.push("/profile")}
    >
      {({ pressed }) => (
        <View className="rounded-full border-2 border-canvas dark:border-surface" style={{ opacity: pressed ? 0.75 : 1 }}>
          <UserAvatar size={36} />
        </View>
      )}
    </Pressable>
  );
}
