import { useColorScheme } from "nativewind";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager } from "react-native";
import { WebView } from "react-native-webview";

import { currentLanguage } from "@/i18n";

import { buildDemoHtml, type DemoStrings } from "./demo-html";

/**
 * The animated "How Neem works" tour (HTML/SVG, see demo-html.ts) in a WebView, in the app's
 * language, direction and appearance. Transparent, so the screen's own backdrop shows behind it.
 */
export function DemoPlayer({
  insets,
  onReady,
}: {
  insets: { top: number; bottom: number; end: number };
  /** The page is drawn with its fonts and starts playing (see DemoSkeleton). */
  onReady: () => void;
}) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const language = currentLanguage();
  const dark = colorScheme === "dark";

  const html = useMemo(
    () =>
      buildDemoHtml({
        strings: t("demo.art", { returnObjects: true }) as DemoStrings,
        dark,
        rtl: I18nManager.isRTL,
        lang: language,
        insets,
        background: "transparent",
      }),
    // A new language or appearance restarts the tour; insets only settle once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, dark, language, insets.top, insets.bottom, insets.end],
  );

  return (
    <WebView
      originWhitelist={["*"]}
      source={{ html }}
      style={{ flex: 1, backgroundColor: "transparent" }}
      containerStyle={{ backgroundColor: "transparent" }}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      // Nothing in the tour navigates; keep the WebView on it.
      onShouldStartLoadWithRequest={(request) => request.url === "about:blank" || request.url.startsWith("data:")}
      onMessage={(event) => event.nativeEvent.data === "neem-demo:ready" && onReady()}
    />
  );
}
