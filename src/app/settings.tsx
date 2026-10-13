import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { Subpage } from "@/components/menu/subpage";
import { SegmentedControl } from "@/components/segmented-control";
import { AppearancePicker } from "@/components/settings/appearance-picker";
import { changesDirection, currentLanguage, type Language, LANGUAGES, setLanguage } from "@/i18n";
import { useApi } from "@/lib/api";
import { useAppearanceSetting } from "@/theme/appearance";
import { useThemeColors } from "@/theme/colors";

/** Settings page, opened from the menu: language and appearance. */
export default function Settings() {
  const { t } = useTranslation();
  const api = useApi();
  const [appearance, setAppearance] = useAppearanceSetting();
  const [busy, setBusy] = useState(false);
  // Held in state, like the appearance: a bare currentLanguage() read is memoized by the React
  // Compiler and would keep showing the old language. Updated on tap, so the pill moves at once.
  const [language, setSelectedLanguage] = useState(currentLanguage);

  const changeLanguage = async (next: Language) => {
    if (next === language || busy) return;
    const previous = language;
    setSelectedLanguage(next);
    setBusy(true);
    // AI text (skin profile, analysis, summaries) is written in the account's language: update it first,
    // since switching to or from Arabic restarts the app.
    await api("/api/me", { method: "POST", json: { locale: next } }).catch((err) =>
      console.warn("Saving the language failed:", err),
    );
    // A direction change restarts the app, which reopens the current route: return to the main
    // screen first so it restarts there.
    if (changesDirection(next) && router.canDismiss()) router.dismissAll();
    try {
      await setLanguage(next);
    } catch (err) {
      console.error("Changing the language failed:", err);
      setSelectedLanguage(previous);
    }
    setBusy(false);
  };

  return (
    <Subpage title={t("settings.title")} backLabel={t("settings.back")}>
      <Section title={t("settings.language")} hint={t("settings.languageHint")} icon={{ ios: "globe", android: "language" }}>
        <SegmentedControl
          size="compact"
          // Each language is written in its own script.
          options={LANGUAGES.map((l) => ({ value: l.code, label: l.nativeName }))}
          value={language}
          onChange={(next) => void changeLanguage(next)}
        />
      </Section>

      <Section
        title={t("settings.appearance")}
        hint={t("settings.appearanceHint")}
        icon={{ ios: "circle.lefthalf.filled", android: "contrast" }}
      >
        <AppearancePicker value={appearance} onChange={setAppearance} />
      </Section>
    </Subpage>
  );
}

function Section({
  title,
  hint,
  icon,
  children,
}: {
  title: string;
  hint: string;
  icon: SymbolViewProps["name"];
  children: ReactNode;
}) {
  const colors = useThemeColors();
  return (
    <View className="mt-8">
      <View className="flex-row items-center gap-2 px-1">
        <SymbolView name={icon} size={16} tintColor={colors.mark} />
        <Text accessibilityRole="header" className="text-left font-sans-semibold text-[17px] text-heading">
          {title}
        </Text>
      </View>
      <Text maxFontSizeMultiplier={1.3} className="mb-3 mt-1 px-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {hint}
      </Text>
      {children}
    </View>
  );
}
