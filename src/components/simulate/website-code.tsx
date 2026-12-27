import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { TextInput } from "@/components/text-input";
import { ApiError, useApi } from "@/lib/api";
import type { TryProduct } from "@/lib/to-try";
import { readTryCode } from "@/shared/marketplace/try-code";
import { useThemeColors } from "@/theme/colors";

import { TryRow } from "./waiting-products";

/** The code the website shows under a product: typed here, it opens that product (PLAN.md 7.15). */
export function WebsiteCode({ onProduct }: { onProduct: (slug: string) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const [text, setText] = useState("");
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<"codeUnknown" | "codeFailed" | null>(null);
  // Rarely two products share a code: the person says which.
  const [several, setSeveral] = useState<TryProduct[]>([]);
  const code = readTryCode(text);

  const find = async () => {
    if (!code || looking) return;
    setLooking(true);
    setProblem(null);
    try {
      const { products } = (await (await api(`/api/marketplace/try?code=${code}`)).json()) as { products: TryProduct[] };
      if (products.length === 1) {
        setText("");
        onProduct(products[0].slug);
      } else setSeveral(products);
    } catch (err) {
      setProblem(err instanceof ApiError && err.status === 404 ? "codeUnknown" : "codeFailed");
    } finally {
      setLooking(false);
    }
  };

  return (
    <GlassSurface radius={14} className="p-4">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
        {t("seeOnMe.code")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {t("seeOnMe.codeBody")}
      </Text>
      <View className="mt-3 flex-row gap-2">
        {/* The code reads left to right in every language. */}
        <TextInput
          accessibilityLabel={t("seeOnMe.code")}
          value={text}
          onChangeText={(next) => {
            setText(next.toUpperCase());
            setProblem(null);
            setSeveral([]);
          }}
          onSubmitEditing={() => void find()}
          placeholder="A1B 2C3"
          placeholderTextColor={colors.foregroundMuted}
          selectionColor={colors.mark}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="search"
          maxLength={10}
          maxFontSizeMultiplier={1.2}
          className={`h-12 flex-1 rounded-[12px] px-4 text-center font-sans-semibold text-[18px] tracking-[2px] text-heading ${GLASS_LITE}`}
          style={{ writingDirection: "ltr" }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !code, busy: looking }}
          disabled={!code}
          onPress={() => void find()}
          className={`h-12 min-w-[88px] items-center justify-center rounded-[12px] px-4 active:opacity-70 ${GLASS_LITE}`}
          style={code ? undefined : { opacity: 0.45 }}
        >
          <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[15px] text-heading">
            {t("seeOnMe.codeFind")}
          </Text>
        </Pressable>
      </View>
      {problem && (
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[13px] leading-[18px]" style={{ color: colors.danger }}>
          {t(`seeOnMe.${problem}`)}
        </Text>
      )}
      {several.length > 0 && (
        <View className="mt-3 gap-2.5">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading">
            {t("seeOnMe.codeWhich")}
          </Text>
          {several.map((product) => (
            <TryRow key={product.slug} product={product} onTry={() => onProduct(product.slug)} />
          ))}
        </View>
      )}
    </GlassSurface>
  );
}
