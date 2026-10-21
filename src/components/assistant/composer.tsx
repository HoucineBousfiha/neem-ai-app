import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { transcriptStyle, VoiceControls } from "@/components/voice/voice-controls";
import { ASSISTANT_MAX_MESSAGE } from "@/lib/assistant-types";
import { useDictation } from "@/lib/use-dictation";
import { useThemeColors } from "@/theme/colors";

/**
 * The message field: a glass capsule that grows with the text (up to a few lines), a microphone to
 * speak the message instead, and a round send button, forest once there is something to send.
 * Speaking turns the capsule into a listening bar (the words as they're recognized, a live waveform,
 * the spoken language, cancel and done); the words then land in the field, to check before sending.
 * Sending clears the field at once; the reply shows in the thread.
 */
export function Composer({ onSend, disabled = false }: { onSend: (text: string) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const [text, setText] = useState("");
  // What was said joins what was already typed.
  const dictation = useDictation((said) => setText((typed) => [typed.trim(), said].filter(Boolean).join(" ").slice(0, ASSISTANT_MAX_MESSAGE)));
  const listening = dictation.status !== "idle";
  const ready = text.trim().length > 0 && !disabled;

  const send = () => {
    const value = text.trim();
    if (!value || disabled) return;
    onSend(value);
    setText("");
  };

  if (listening) {
    return (
      <GlassSurface radius={26} className="px-1.5 pb-1.5 pt-2.5" accessibilityLiveRegion="polite">
        <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(180)}>
          <Text
            maxFontSizeMultiplier={1.4}
            numberOfLines={3}
            className={`px-3 font-sans text-[16px] leading-[21px] ${dictation.transcript ? "text-foreground" : "text-foreground-muted"}`}
            style={dictation.transcript ? transcriptStyle(dictation.language) : { textAlign: "left" }}
          >
            {dictation.transcript || t("assistant.voice.speak")}
          </Text>
          <View className="mt-1.5">
            <VoiceControls dictation={dictation} />
          </View>
        </Animated.View>
      </GlassSurface>
    );
  }

  return (
    <GlassSurface radius={26} className="flex-row items-end gap-1 py-1.5 pe-1.5 ps-4">
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={t("assistant.placeholder")}
        placeholderTextColor={colors.foregroundMuted}
        accessibilityLabel={t("assistant.placeholder")}
        multiline
        maxLength={ASSISTANT_MAX_MESSAGE}
        maxFontSizeMultiplier={1.4}
        submitBehavior="newline"
        className="max-h-[120px] min-h-[40px] flex-1 py-2.5 text-left font-sans text-[16px] leading-[21px] text-foreground"
        style={{ textAlignVertical: "center" }}
      />
      {/* Speak instead of typing: asks for the microphone the first time. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("assistant.voice.start")}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => void dictation.start()}
        hitSlop={6}
      >
        {({ pressed }) => (
          <View className="h-10 w-10 items-center justify-center rounded-full" style={{ opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }}>
            <SymbolView name={{ ios: "mic", android: "mic" }} size={20} tintColor={colors.mark} />
          </View>
        )}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t("assistant.send")} accessibilityState={{ disabled: !ready }} disabled={!ready} onPress={send} hitSlop={6}>
        {({ pressed }) => (
          <View
            className={`h-10 w-10 items-center justify-center rounded-full ${ready ? "" : "bg-foreground-muted/15"}`}
            style={{
              opacity: pressed ? 0.85 : 1,
              ...(ready && { experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` }),
            }}
          >
            <SymbolView name={{ ios: "arrow.up", android: "arrow_upward" }} size={18} weight="semibold" tintColor={ready ? colors.onBrand : colors.foregroundMuted} />
          </View>
        )}
      </Pressable>
    </GlassSurface>
  );
}
