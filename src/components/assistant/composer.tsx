import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, TextInput, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ASSISTANT_MAX_MESSAGE } from "@/lib/assistant-types";
import { useThemeColors } from "@/theme/colors";

/**
 * The message field: a glass capsule that grows with the text (up to a few lines) and a round send
 * button, forest once there is something to send. Sending clears the field at once; the reply
 * shows in the thread.
 */
export function Composer({ onSend, disabled = false }: { onSend: (text: string) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [text, setText] = useState("");
  const ready = text.trim().length > 0 && !disabled;

  const send = () => {
    const value = text.trim();
    if (!value || disabled) return;
    onSend(value);
    setText("");
  };

  return (
    <GlassSurface radius={26} className="flex-row items-end gap-2 py-1.5 pe-1.5 ps-4">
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
