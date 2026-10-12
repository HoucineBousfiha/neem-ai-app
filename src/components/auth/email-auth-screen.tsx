import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  I18nManager,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand-lockup";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

type Props = {
  title: string;
  subtitle: string;
  /** Defaults to leaving the screen; flows with steps pass their own "previous step". */
  onBack?: () => void;
  children: ReactNode;
  /** Pinned under the form, e.g. "Don't have an account? Sign up". */
  footer?: ReactNode;
};

/** Shared frame of the email sign-in, sign-up and password reset screens. */
// Opened from a link or after a reload there may be no history: return to the sign-in options.
const leave = () => (router.canGoBack() ? router.back() : router.replace("/sign-in"));

export function EmailAuthScreen({ title, subtitle, onBack = leave, children, footer }: Props) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("emailAuth.back")}
            hitSlop={12}
            onPress={onBack}
            className="ms-5 h-11 w-11 items-center justify-center"
          >
            <SymbolView
              name={{ ios: "chevron.left", android: "arrow_back" }}
              size={20}
              weight="medium"
              tintColor={colors.heading}
              style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
            />
          </Pressable>

          <View className="flex-1 px-8">
            <View className="mt-2 self-center">
              <BrandLockup />
            </View>

            <Text className="mt-8 text-center font-display text-[30px] leading-[36px] text-heading">{title}</Text>
            <Text className="mt-2 text-center font-sans text-body-lg text-foreground-muted">{subtitle}</Text>

            <View className="mt-8 gap-5">{children}</View>

            {footer && <View className="mt-auto items-center pt-8">{footer}</View>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
