import { useSignIn, useSignUp } from "@clerk/expo";
import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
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

import { TextField } from "@/components/auth/text-field";
import { BrandLockup } from "@/components/brand-lockup";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { authErrorMessageKey, clerkErrorCode } from "@/lib/auth-errors";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/**
 * - credentials: email + password. Signs in, or creates the account when the email is new.
 * - verify-sign-up: new account, confirm the email with the code Clerk sent.
 * - verify-sign-in: known account on a new device (Clerk's client trust), confirm with an email code.
 */
type Step = "credentials" | "verify-sign-up" | "verify-sign-in";

export default function EmailSignIn() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const { signIn, fetchStatus: signInStatus } = useSignIn();
  const { signUp, fetchStatus: signUpStatus } = useSignUp();

  const [step, setStep] = useState<Step>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<{ text: string; tone: "error" | "info" } | null>(null);
  const busy = signInStatus === "fetching" || signUpStatus === "fetching";

  const fail = (error: unknown) => setMessage({ text: t(authErrorMessageKey(error)), tone: "error" });

  // Finalizing activates the session; the root layout's guards then show the home screen.
  const submitCredentials = async () => {
    setMessage(null);
    const emailAddress = email.trim();

    const { error } = await signIn.password({ emailAddress, password });
    if (error) {
      if (clerkErrorCode(error) !== "form_identifier_not_found") return fail(error);

      // New email: create the account, then verify the address.
      const { error: signUpError } = await signUp.password({ emailAddress, password });
      if (signUpError) return fail(signUpError);
      if (signUp.status === "complete") return void (await signUp.finalize());

      const { error: sendError } = await signUp.verifications.sendEmailCode();
      if (sendError) return fail(sendError);
      return setStep("verify-sign-up");
    }

    if (signIn.status === "complete") return void (await signIn.finalize());

    // New device, or an email second factor: Clerk asks for a code sent to the inbox.
    const canUseEmailCode = signIn.supportedSecondFactors?.some((f) => f.strategy === "email_code");
    if ((signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") && canUseEmailCode) {
      const { error: sendError } = await signIn.mfa.sendEmailCode();
      if (sendError) return fail(sendError);
      return setStep("verify-sign-in");
    }

    fail(null);
  };

  const submitCode = async () => {
    setMessage(null);
    if (step === "verify-sign-up") {
      const { error } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
      if (error) return fail(error);
      if (signUp.status === "complete") return void (await signUp.finalize());
    } else {
      const { error } = await signIn.mfa.verifyEmailCode({ code: code.trim() });
      if (error) return fail(error);
      if (signIn.status === "complete") return void (await signIn.finalize());
    }
    fail(null);
  };

  const resendCode = async () => {
    setMessage(null);
    const { error } =
      step === "verify-sign-up" ? await signUp.verifications.sendEmailCode() : await signIn.mfa.sendEmailCode();
    if (error) return fail(error);
    setMessage({ text: t("emailAuth.codeResent"), tone: "info" });
  };

  const startOver = async () => {
    await Promise.all([signIn.reset(), signUp.reset()]);
    setCode("");
    setMessage(null);
    setStep("credentials");
  };

  const verifying = step !== "credentials";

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
            onPress={verifying ? startOver : router.back}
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

            <Text className="mt-8 text-center font-display text-[30px] leading-[36px] text-heading">
              {t(verifying ? "emailAuth.verifyTitle" : "emailAuth.title")}
            </Text>
            <Text className="mt-2 text-center font-sans text-body-lg text-foreground-muted">
              {verifying ? t("emailAuth.verifySubtitle", { email: email.trim() }) : t("emailAuth.subtitle")}
            </Text>

            <View className="mt-8 gap-5">
              {verifying ? (
                <TextField
                  key="code"
                  label={t("emailAuth.codeLabel")}
                  icon={{ ios: "number", android: "pin" }}
                  value={code}
                  onChangeText={setCode}
                  placeholder="000000"
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={submitCode}
                />
              ) : (
                <>
                  <TextField
                    label={t("emailAuth.emailLabel")}
                    icon={{ ios: "envelope", android: "mail" }}
                    value={email}
                    onChangeText={setEmail}
                    placeholder={t("emailAuth.emailPlaceholder")}
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                  />
                  <TextField
                    label={t("emailAuth.passwordLabel")}
                    icon={{ ios: "lock", android: "lock" }}
                    value={password}
                    onChangeText={setPassword}
                    placeholder={t("emailAuth.passwordPlaceholder")}
                    secureTextEntry={!showPassword}
                    textContentType="password"
                    autoComplete="password"
                    autoCapitalize="none"
                    returnKeyType="go"
                    onSubmitEditing={submitCredentials}
                    trailing={
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t(showPassword ? "emailAuth.hidePassword" : "emailAuth.showPassword")}
                        hitSlop={10}
                        onPress={() => setShowPassword((v) => !v)}
                      >
                        <SymbolView
                          name={
                            showPassword
                              ? { ios: "eye.slash", android: "visibility_off" }
                              : { ios: "eye", android: "visibility" }
                          }
                          size={18}
                          tintColor={colors.foregroundMuted}
                        />
                      </Pressable>
                    }
                  />
                </>
              )}

              {message && (
                <Text
                  accessibilityLiveRegion="polite"
                  className={`font-sans text-body-md ${message.tone === "error" ? "text-error" : "text-foreground-muted"}`}
                >
                  {message.text}
                </Text>
              )}

              {/* Mount point for Clerk's bot protection on sign-up. */}
              <View nativeID="clerk-captcha" />

              <PrimaryButton
                label={t(verifying ? "emailAuth.verify" : "emailAuth.submit")}
                loading={busy}
                onPress={verifying ? submitCode : submitCredentials}
              />

              {verifying && (
                <View className="items-center gap-4">
                  <TextLink label={t("emailAuth.resend")} onPress={resendCode} disabled={busy} />
                  <TextLink label={t("emailAuth.useDifferentEmail")} onPress={startOver} disabled={busy} />
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={8} disabled={disabled} onPress={onPress}>
      <Text className="font-sans-medium text-label-lg text-brand dark:text-mark">{label}</Text>
    </Pressable>
  );
}
