import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, type TextStyle, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { type useDictation, VOICE_LANGUAGES, type VoiceLanguage } from "@/lib/use-dictation";
import { useThemeColors } from "@/theme/colors";

import { VoiceWave } from "./voice-wave";

type Dictation = ReturnType<typeof useDictation>;

// The spoken language's pill: short, each in its own script; tapping moves to the next one.
const VOICE_LABEL: Record<VoiceLanguage, string> = { en: "EN", fr: "FR", ar: "عربي" };
const VOICE_NAME: Record<VoiceLanguage, string> = { en: "English", fr: "Français", ar: "العربية" };
const nextVoice = (current: VoiceLanguage) => VOICE_LANGUAGES[(VOICE_LANGUAGES.indexOf(current) + 1) % VOICE_LANGUAGES.length];

/** The spoken words read in their own language's direction (Arabic right to left in an English app too). */
export function transcriptStyle(language: VoiceLanguage): TextStyle {
  return { writingDirection: language === "ar" ? "rtl" : "ltr", textAlign: "auto" };
}

/**
 * The controls while voice input listens, shared by every field that takes dictation (the assistant's
 * message, the skin description): cancel, the live waveform, the spoken language (tap for the next
 * one) and done.
 */
export function VoiceControls({ dictation }: { dictation: Dictation }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const stopping = dictation.status === "stopping";

  return (
    <View className="flex-row items-center gap-2.5">
      <Pressable accessibilityRole="button" accessibilityLabel={t("assistant.voice.cancel")} onPress={dictation.cancel} hitSlop={6}>
        {({ pressed }) => (
          <View className={`h-10 w-10 items-center justify-center rounded-full ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
            <SymbolView name={{ ios: "xmark", android: "close" }} size={14} weight="bold" tintColor={colors.foregroundMuted} />
          </View>
        )}
      </Pressable>
      <View accessible accessibilityLabel={t("assistant.voice.listening")} className="flex-1">
        <VoiceWave level={dictation.level} />
      </View>
      {/* The language being spoken, apart from the app's: tap for the next one. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("assistant.voice.languageLabel", { language: VOICE_NAME[dictation.language] })}
        accessibilityHint={t("assistant.voice.languageHint")}
        disabled={stopping}
        onPress={() => dictation.chooseLanguage(nextVoice(dictation.language))}
        hitSlop={6}
      >
        {({ pressed }) => (
          <View className={`h-8 min-w-[44px] flex-row items-center justify-center gap-1 rounded-full px-2.5 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
            <SymbolView name={{ ios: "globe", android: "language" }} size={12} tintColor={colors.mark} />
            <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[13px] text-heading">
              {VOICE_LABEL[dictation.language]}
            </Text>
          </View>
        )}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("assistant.voice.done")}
        accessibilityState={{ disabled: stopping }}
        disabled={stopping}
        onPress={dictation.finish}
        hitSlop={6}
      >
        {({ pressed }) => (
          <View
            className="h-10 w-10 items-center justify-center rounded-full"
            style={{
              opacity: stopping ? 0.6 : pressed ? 0.85 : 1,
              experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)`,
            }}
          >
            <SymbolView name={{ ios: "checkmark", android: "check" }} size={16} weight="bold" tintColor={colors.onBrand} />
          </View>
        )}
      </Pressable>
    </View>
  );
}
