import { useClerk } from "@clerk/expo";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { PulseDots } from "@/components/skeleton/skeleton";
import { useApi } from "@/lib/api";
import { unregisterDevice } from "@/lib/notifications/push";
import { useThemeColors } from "@/theme/colors";

/** Secondary glass capsule that ends the session; the forest fill stays reserved for primary actions. */
export function LogOutButton({ disabled = false, className }: { disabled?: boolean; className?: string }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { signOut } = useClerk();
  const api = useApi();
  const [busy, setBusy] = useState(false);

  const logOut = async () => {
    setBusy(true);
    // While still signed in: this phone stops getting the account's reminders.
    await unregisterDevice(api);
    // The marketplace stays open; the root layout closes the screens that need an account.
    await signOut().catch((err) => {
      console.error("Sign-out failed:", err);
      setBusy(false);
    });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy || disabled }}
      disabled={busy || disabled}
      onPress={() => void logOut()}
      className={className}
    >
      {({ pressed }) => (
        <View
          className={`h-[52px] flex-row items-center justify-center gap-2.5 rounded-full ${GLASS_LITE}`}
          style={{ opacity: pressed ? 0.8 : 1 }}
        >
          {busy ? (
            <PulseDots color={colors.heading} />
          ) : (
            <>
              <SymbolView
                name={{ ios: "rectangle.portrait.and.arrow.right", android: "logout" }}
                size={16}
                tintColor={colors.heading}
              />
              <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[16px] text-heading">
                {t("profile.signOut")}
              </Text>
            </>
          )}
        </View>
      )}
    </Pressable>
  );
}
