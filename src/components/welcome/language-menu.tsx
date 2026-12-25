import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, Text } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { LANGUAGES, setLanguage } from "@/i18n";

import { LanguagePill } from "./language-pill";

/** Fallback picker (Android/web) until those platforms get their own design. */
export function LanguageMenu() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const current = LANGUAGES.find((l) => l.code === i18n.language) ?? LANGUAGES[0];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("language.changeLabel")}
        onPress={() => setOpen(true)}
        hitSlop={7}
      >
        <LanguagePill label={current.nativeName} />
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable className="flex-1 items-center justify-center bg-canvas/80" onPress={() => setOpen(false)}>
          <GlassSurface radius={20} className="w-64 overflow-hidden">
            {LANGUAGES.map((language) => (
              <Pressable
                key={language.code}
                className="border-b border-glass-edge/60 px-5 py-4 active:bg-glass/40"
                onPress={() => {
                  setOpen(false);
                  void setLanguage(language.code);
                }}
              >
                <Text
                  className={`text-left text-body-lg ${language.code === current.code ? "font-sans-semibold text-primary" : "font-sans text-foreground"}`}
                >
                  {language.nativeName}
                </Text>
              </Pressable>
            ))}
          </GlassSurface>
        </Pressable>
      </Modal>
    </>
  );
}
