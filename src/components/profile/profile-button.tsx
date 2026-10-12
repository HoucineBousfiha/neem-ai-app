import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";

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
        // Avatar set in a glass ring, like a jewel in its bezel.
        <GlassSurface radius={22} style={{ padding: 3, transform: [{ scale: pressed ? 0.94 : 1 }] }}>
          <UserAvatar size={36} />
        </GlassSurface>
      )}
    </Pressable>
  );
}
