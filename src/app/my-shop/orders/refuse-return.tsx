import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Text, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { FieldError } from "@/components/market/listing-parts";
import { useApi } from "@/lib/api";
import { moveShopReturn } from "@/lib/marketplace/shop-orders";
import { checkReturnNote, RETURN_NOTE_MAX } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/**
 * Refusing a return, a sheet from the shop's order: a few words for the buyer (they see them, and
 * can ask Neem to decide). Confirming closes the sheet at once; the order shows the refusal and an
 * alert says how it went.
 */
export default function RefuseReturn() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const { number } = useLocalSearchParams<{ number?: string }>();
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const check = checkReturnNote(note, true);

  const confirm = () => {
    setTried(true);
    if (!number || !check.ok || !check.note) return;
    router.back();
    moveShopReturn(api, number, "refused", check.note);
  };

  // One scroll view, first in the sheet (native sheets size and drag by it).
  return (
    <ScrollView className="flex-1 bg-canvas" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 24 }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[26px] leading-[32px] text-heading">
        {t("market.returns.refuseTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {t("market.returns.refuseHint")}
      </Text>

      <Text maxFontSizeMultiplier={1.2} className="mt-5 px-1 text-left font-sans-medium text-[14px] text-heading">
        {t("market.returns.refuseNoteLabel")}
      </Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={t("market.returns.refusePlaceholder")}
        placeholderTextColor={colors.foregroundMuted}
        maxLength={RETURN_NOTE_MAX}
        multiline
        autoFocus
        textAlignVertical="top"
        className={`mt-2 min-h-[110px] rounded-[18px] px-4 py-3 text-left font-sans text-[15px] text-heading ${GLASS_LITE}`}
      />
      {tried && !check.ok && <FieldError text={t("market.returns.refuseNoteMissing")} />}

      <Pressable
        accessibilityRole="button"
        onPress={confirm}
        className="mt-7 h-[52px] flex-row items-center justify-center gap-2 rounded-full active:opacity-80"
        style={{ backgroundColor: colors.alertError }}
      >
        <SymbolView name={{ ios: "xmark", android: "close" }} size={15} weight="semibold" tintColor={colors.onBrand} />
        <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[16px] text-on-brand">
          {t("market.returns.refuseConfirm")}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
