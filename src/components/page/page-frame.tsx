import { type Href, router } from "expo-router";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { HeaderBack, PageHeader } from "@/components/page/page-header";

/**
 * Frame for a page pushed over the tabs that scrolls on its own (My routine, for instance): the
 * standard header, then the children own the rest of the screen (Subpage scrolls for you instead).
 */
export function PageFrame({
  title,
  subtitle,
  backLabel,
  fallback,
  trailing,
  children,
}: {
  title: string;
  subtitle?: string;
  backLabel: string;
  /** Where Back goes when there is nothing to go back to (opened on its own, from a link). */
  fallback: Href;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View className="flex-1 bg-canvas">
      <PageHeader
        title={title}
        start={<HeaderBack label={backLabel} onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))} />}
        end={trailing}
      />
      <View className="flex-1 px-4">
        {subtitle && (
          <Text maxFontSizeMultiplier={1.3} className="px-6 pt-1 text-center font-sans text-[14px] leading-[20px] text-foreground-muted">
            {subtitle}
          </Text>
        )}
        {children}
      </View>
    </View>
  );
}
