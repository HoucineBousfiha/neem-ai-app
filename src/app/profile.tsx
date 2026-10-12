import { useClerk, useUser } from "@clerk/expo";
import { Redirect, router, useNavigation } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Alert, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { UserAvatar } from "@/components/profile/user-avatar";
import { SegmentedControl } from "@/components/segmented-control";
import { changesDirection, currentLanguage, type Language, LANGUAGES, setLanguage } from "@/i18n";
import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { useAppearanceSetting } from "@/theme/appearance";
import { useThemeColors } from "@/theme/colors";

// The sheet reserves the home-indicator inset under its content. From iOS 26, partial-height sheets
// float above the screen edge, clear of the home indicator, so that reserve is empty space: cancel it.
// Older sheets sit on the edge and need it.
const FLOATING_SHEET = Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 26;

/**
 * Profile bottom sheet (native form sheet, sized to its content): who is signed in,
 * language, appearance, log out and account deletion.
 */
export default function Profile() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { user } = useUser();
  const { signOut } = useClerk();
  const api = useApi();
  const [appearance, setAppearance] = useAppearanceSetting();
  const [busy, setBusy] = useState<"language" | "signOut" | "delete" | null>(null);

  const navigation = useNavigation();
  const { state: account } = useAccount();
  const [closing, setClosing] = useState(false);

  // Ignore taps while the sheet slides away (a second back would pop the screen under it), and
  // when the sheet is the only screen (opened from a link or restored after a reload), go to
  // where this account belongs instead of back.
  const mainScreen =
    account.status === "ready" && account.account.freeSimulation ? "/free-simulation" : "/home";
  const close = () => {
    if (closing) return;
    setClosing(true);
    if (router.canGoBack()) return router.back();
    router.replace(mainScreen);
  };

  const name = user?.fullName || user?.firstName;
  const email = user?.primaryEmailAddress?.emailAddress;
  // Held in state, like the appearance: a bare currentLanguage() read is memoized by the React
  // Compiler and would keep showing the old language. Updated on tap, so the pill moves at once.
  const [language, setSelectedLanguage] = useState(currentLanguage);

  const changeLanguage = async (next: Language) => {
    if (next === language || busy) return;
    const previous = language;
    setSelectedLanguage(next);
    setBusy("language");
    // AI text (skin profile, analysis, summaries) is written in the account's language: update it first,
    // since switching to or from Arabic restarts the app.
    await api("/api/me", { method: "POST", json: { locale: next } }).catch((err) =>
      console.warn("Saving the language failed:", err),
    );
    // A direction change restarts the app, which reopens the current route: close the sheet
    // first so it restarts on the main screen.
    if (changesDirection(next) && router.canGoBack()) router.back();
    try {
      await setLanguage(next);
    } catch (err) {
      console.error("Changing the language failed:", err);
      setSelectedLanguage(previous);
    }
    setBusy(null);
  };

  const logOut = async () => {
    setBusy("signOut");
    // The root layout's guards return to the welcome screen once the session ends.
    await signOut().catch((err) => {
      console.error("Sign-out failed:", err);
      setBusy(null);
    });
  };

  const deleteAccount = async () => {
    setBusy("delete");
    try {
      await api("/api/me", { method: "DELETE" });
      // Inngest deletes the user from Neon and Clerk; end the session here right away.
      await signOut();
    } catch (err) {
      console.error("Account deletion failed:", err);
      Alert.alert(t("profile.deleteFailed"));
      setBusy(null);
    }
  };

  const confirmDelete = () =>
    Alert.alert(t("profile.deleteConfirmTitle"), t("profile.deleteConfirmMessage"), [
      { text: t("profile.cancel"), style: "cancel" },
      { text: t("profile.deleteConfirm"), style: "destructive", onPress: deleteAccount },
    ]);

  // The sheet only makes sense over a screen. Restored as the only screen (after a restart, or
  // from a link) it would render full screen: show the main screen instead.
  if (!navigation.canGoBack()) return <Redirect href={mainScreen} />;

  return (
    // No flex: the sheet takes the height of its content.
    <View
      className="bg-canvas px-6 pt-7"
      style={FLOATING_SHEET ? { paddingBottom: 16, marginBottom: -insets.bottom } : { paddingBottom: 8 }}
    >
      <View className="flex-row items-center justify-between">
        <Text accessibilityRole="header" className="text-left font-display text-[26px] leading-[32px] text-heading">
          {t("profile.title")}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("profile.close")}
          hitSlop={12}
          onPress={close}
          className="h-9 w-9 items-center justify-center"
        >
          {({ pressed }) => (
            <SymbolView
              name={{ ios: "xmark", android: "close" }}
              size={17}
              weight="medium"
              tintColor={colors.heading}
              style={{ opacity: pressed ? 0.5 : 1 }}
            />
          )}
        </Pressable>
      </View>

      <GlassSurface radius={24} className="mt-6 flex-row items-center gap-4 p-4">
        <GlassSurface radius={31} elevated={false} style={{ padding: 3 }}>
          <UserAvatar size={56} />
        </GlassSurface>
        <View className="flex-1">
          {name && (
            <Text numberOfLines={1} className="text-left font-sans-semibold text-[17px] text-heading">
              {name}
            </Text>
          )}
          {email && (
            <Text numberOfLines={1} className="mt-0.5 text-left font-sans text-[14px] text-foreground-muted">
              {email}
            </Text>
          )}
        </View>
      </GlassSurface>

      <Section title={t("profile.language")} icon={{ ios: "globe", android: "language" }}>
        <SegmentedControl
          size="compact"
          // Each language is written in its own script.
          options={LANGUAGES.map((l) => ({ value: l.code, label: l.nativeName }))}
          value={language}
          onChange={(next) => void changeLanguage(next)}
        />
      </Section>

      <Section title={t("profile.appearance")} icon={{ ios: "circle.lefthalf.filled", android: "contrast" }}>
        <SegmentedControl
          size="compact"
          options={[
            { value: "light", label: t("profile.appearanceLight") },
            { value: "dark", label: t("profile.appearanceDark") },
            { value: "system", label: t("profile.appearanceSystem") },
          ]}
          value={appearance}
          onChange={setAppearance}
        />
      </Section>

      {/* Secondary button: a glass capsule, so the forest stays reserved for primary actions. */}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: busy === "signOut", disabled: busy !== null }}
        disabled={busy !== null}
        onPress={() => void logOut()}
        className="mt-8"
      >
        {({ pressed }) => (
          <View
            className={`h-[50px] flex-row items-center justify-center gap-2.5 rounded-full ${GLASS_LITE}`}
            style={{ opacity: pressed ? 0.8 : 1 }}
          >
            {busy === "signOut" ? (
              <ActivityIndicator size="small" color={colors.heading} />
            ) : (
              <>
                <SymbolView
                  name={{ ios: "rectangle.portrait.and.arrow.right", android: "logout" }}
                  size={16}
                  tintColor={colors.heading}
                />
                <Text className="font-sans-medium text-[16px] text-heading">{t("profile.signOut")}</Text>
              </>
            )}
          </View>
        )}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: busy === "delete", disabled: busy !== null }}
        disabled={busy !== null}
        onPress={confirmDelete}
        className="mt-2 h-11 items-center justify-center"
      >
        {busy === "delete" ? (
          <ActivityIndicator size="small" color={colors.danger} />
        ) : (
          <Text className="font-sans-medium text-[15px] text-error">{t("profile.deleteAccount")}</Text>
        )}
      </Pressable>
    </View>
  );
}

function Section({ title, icon, children }: { title: string; icon: SymbolViewProps["name"]; children: ReactNode }) {
  const colors = useThemeColors();
  return (
    <View className="mt-6">
      <View className="mb-2.5 flex-row items-center gap-2 ps-1">
        <SymbolView name={icon} size={15} tintColor={colors.mark} />
        <Text accessibilityRole="header" className="text-left font-sans-semibold text-[16px] text-heading">
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}
