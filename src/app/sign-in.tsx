import { isClerkAPIResponseError, useSSO } from "@clerk/expo";
import { useSignInWithApple } from "@clerk/expo/apple";
import * as Sentry from "@sentry/react-native";
import { Image } from "@/components/app-image";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { Trans, useTranslation } from "react-i18next";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AuthBackdrop } from "@/components/auth/auth-backdrop";
import { AuthButton } from "@/components/auth/auth-button";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { alerts } from "@/lib/alerts";
import { authErrorMessageKey, clerkErrorCode } from "@/lib/auth-errors";
import { keepSessionOnLaunch } from "@/lib/remember-me";
import { MINIMUM_AGE, openLegalPage } from "@/lib/legal";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

type Strategy = "oauth_google" | "oauth_apple";

// Time for the native Apple sheet to finish its dismissal before another sheet can be presented.
const APPLE_SHEET_DISMISS_MS = 700;

export default function SignIn() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const motion = useMotion();

  const { startSSOFlow } = useSSO();
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  // The option currently signing in: its arrow becomes a spinner and the other options wait.
  const [pending, setPending] = useState<Strategy | null>(null);

  // Google opens in a browser sheet. Apple uses the native iOS sheet: Apple shares the user's name
  // only with the app itself (on the first sign-in), and Clerk saves it on the new account, so the
  // app can greet them by name; Android has no native Apple sign-in and uses the browser. Clerk
  // signs the user in, or creates the account; the root layout's guards then move on.
  // Native Apple sign-in, or the browser when this device or build can't offer it (a build made
  // before Sign in with Apple was added, or a simulator not signed in to an Apple Account).
  // Clerk refusing the native token (401/403, "not authorized") means this Clerk instance doesn't list
  // the iOS app under Native applications (App ID Prefix + Bundle ID): the browser still signs in.
  const signInWithApple = async () => {
    try {
      return await startAppleAuthenticationFlow();
    } catch (err) {
      if (err instanceof Error && /not available/i.test(err.message)) {
        console.warn("Native Apple sign-in unavailable, using the browser:", err.message);
        return startSSOFlow({ strategy: "oauth_apple" });
      }
      if (isClerkAPIResponseError(err) && (err.status === 401 || err.status === 403)) {
        const code = clerkErrorCode(err);
        Sentry.captureException(err, { tags: { auth: "apple_native_rejected", clerk_code: code } });
        console.warn(`Clerk refused the native Apple token (${err.status} ${code}), using the browser:`, err.message);
        // Apple's sheet is still closing: iOS can't present the browser sheet until it has gone.
        await new Promise((resolve) => setTimeout(resolve, APPLE_SHEET_DISMISS_MS));
        return startSSOFlow({ strategy: "oauth_apple" });
      }
      throw err;
    }
  };

  const continueWith = async (strategy: Strategy) => {
    if (pending) return;
    setPending(strategy);
    let signedIn = false;
    try {
      const { createdSessionId, setActive } =
        strategy === "oauth_apple" && Platform.OS === "ios"
          ? await signInWithApple()
          : await startSSOFlow({ strategy });
      // No session means the user closed the sheet: nothing to report.
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId });
        keepSessionOnLaunch();
        signedIn = true;
      }
    } catch (err) {
      console.error(`${strategy} sign-in failed:`, err);
      alerts.error(t(authErrorMessageKey(err)));
    } finally {
      // Signed in: the app moves on to the welcome screen in this same render; keep the options disabled.
      if (!signedIn) setPending(null);
    }
  };

  return (
    <View className="flex-1" style={{ backgroundColor: colors.forestDeep }}>
      {/* The photo is dark in every appearance, so the status bar stays light. */}
      <StatusBar style="light" />
      <AuthBackdrop />

      <View className="flex-1" style={{ paddingTop: insets.top + 55, paddingBottom: Math.max(insets.bottom - 12, 16) }}>
        {/* Swipe back is off app-wide, so the way back to the welcome screen is a button. */}
        <View className="absolute z-10" style={{ top: insets.top + 6, start: 18 }}>
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "arrow_back" }}
            label={t("emailAuth.back")}
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            directional
          />
        </View>
        <Animated.View entering={motion.rise(40)} className="ps-[25px]">
          <BrandLockup tone="onPhoto" />
        </Animated.View>

        <View className="flex-1 justify-center px-[26px] pt-[14px]">
          <Animated.View entering={motion.rise(120, 22)}>
            <Text
              numberOfLines={3}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1}
              className="max-w-[222px] text-left font-display-medium text-[39px] leading-[41px] tracking-[-0.8px] text-on-photo"
            >
              {t("auth.headline")}
            </Text>
          </Animated.View>
          <Animated.View entering={motion.rise(220)}>
            <Text maxFontSizeMultiplier={1.3} className="mt-5 max-w-[200px] text-left font-sans text-[16px] leading-[22px] text-on-photo">
              {t("auth.subtitle")}
            </Text>
          </Animated.View>
        </View>

        <View className="gap-[13px] px-[34px]">
          <Animated.View entering={motion.stagger(0, 320, 90)}>
            <AuthButton
              variant="brand"
              label={t("auth.continueEmail")}
              disabled={pending !== null}
              onPress={() => router.push("/sign-in-email")}
              icon={
                <Image
                  source={remoteImages.envelopeIcon()}
                  style={{ width: 31, height: 23 }}
                  tintColor={colors.onPhoto}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                />
              }
            />
          </Animated.View>
          <Animated.View entering={motion.stagger(1, 320, 90)}>
            <AuthButton
              variant="light"
              label={t("auth.continueGoogle")}
              loading={pending === "oauth_google"}
              disabled={pending !== null}
              onPress={() => continueWith("oauth_google")}
              icon={
                <Image
                  source={remoteImages.googleIcon()}
                  style={{ width: 34, height: 34 }}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                />
              }
            />
          </Animated.View>
          <Animated.View entering={motion.stagger(2, 320, 90)}>
            <AuthButton
              variant="light"
              label={t("auth.continueApple")}
              loading={pending === "oauth_apple"}
              disabled={pending !== null}
              onPress={() => continueWith("oauth_apple")}
              icon={
                Platform.OS === "ios" ? (
                  <SymbolView name="apple.logo" size={38} tintColor={colors.ctaLogo} />
                ) : (
                  <Image
                    source={remoteImages.appleIcon()}
                    style={{ width: 30, height: 30 }}
                    tintColor={colors.ctaLogo}
                    contentFit="contain"
                    cachePolicy="memory-disk"
                  />
                )
              }
            />
          </Animated.View>
        </View>

        <LegalNotice />
      </View>
    </View>
  );
}

/**
 * Consent line under the sign-in options: the minimum age and the two documents, whose names open
 * the hosted pages. Every new account (Apple, Google, email) is created from this screen.
 */
function LegalNotice() {
  const link = "font-sans-medium text-on-photo underline";
  return (
    <Text maxFontSizeMultiplier={1.4} className="mt-[24px] px-[40px] text-center font-sans text-[12px] leading-[18px] text-on-photo/75">
      <Trans
        i18nKey="auth.legal"
        values={{ age: MINIMUM_AGE }}
        components={{
          terms: <Text accessibilityRole="link" className={link} onPress={() => openLegalPage("terms")} />,
          privacy: <Text accessibilityRole="link" className={link} onPress={() => openLegalPage("privacy")} />,
        }}
      />
    </Text>
  );
}
