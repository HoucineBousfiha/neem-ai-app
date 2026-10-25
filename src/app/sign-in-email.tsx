import { useAuth, useSignIn } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { EmailAuthScreen } from "@/components/auth/email-auth-screen";
import { EmailCodeIllustration } from "@/components/auth/email-code-illustration";
import { CheckboxRow, CodeField, type FormMessage, FormMessageText, PromptLink, TextLink } from "@/components/auth/form-bits";
import { PasswordField } from "@/components/auth/password-field";
import { TextField } from "@/components/auth/text-field";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { authErrorMessageKey, PASSWORD_MIN_LENGTH } from "@/lib/auth-errors";
import { rememberedEmail, rememberMeDefault, rememberSignIn } from "@/lib/remember-me";

/**
 * - credentials: email + password.
 * - verify: known account on a new device (Clerk's client trust) or an email second factor;
 *   confirm with the code sent to the inbox.
 */
type Step = "credentials" | "verify";

export default function EmailSignIn() {
  const { t } = useTranslation();
  // Set by the password reset screen when it sends the user back here.
  const params = useLocalSearchParams<{ email?: string; notice?: "passwordUpdated" }>();
  const { signIn, fetchStatus } = useSignIn();

  const [step, setStep] = useState<Step>("credentials");
  const [email, setEmail] = useState(() => params.email || rememberedEmail());
  const [remember, setRemember] = useState(rememberMeDefault);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<FormMessage | null>(
    params.notice ? { text: t(`emailAuth.${params.notice}`), tone: "info" } : null,
  );
  // Signed in: the app moves on to the welcome screen in this same render.
  const { isSignedIn } = useAuth();
  const busy = fetchStatus === "fetching" || !!isSignedIn;

  const fail = (error: unknown) =>
    setMessage({ text: t(authErrorMessageKey(error), { min: PASSWORD_MIN_LENGTH }), tone: "error" });

  // Finalizing activates the session; the root layout's guards then show the home screen.
  const finish = async () => {
    rememberSignIn(remember, email);
    await signIn.finalize();
  };

  const submitCredentials = async () => {
    setMessage(null);
    const { error } = await signIn.password({ emailAddress: email.trim(), password });
    if (error) return fail(error);

    if (signIn.status === "complete") return finish();

    // New device, or an email second factor: Clerk asks for a code sent to the inbox.
    const canUseEmailCode = signIn.supportedSecondFactors?.some((f) => f.strategy === "email_code");
    if ((signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") && canUseEmailCode) {
      const { error: sendError } = await signIn.mfa.sendEmailCode();
      if (sendError) return fail(sendError);
      return setStep("verify");
    }

    fail(null);
  };

  const submitCode = async () => {
    setMessage(null);
    const { error } = await signIn.mfa.verifyEmailCode({ code: code.trim() });
    if (error) return fail(error);
    if (signIn.status === "complete") return finish();
    fail(null);
  };

  const resendCode = async () => {
    setMessage(null);
    const { error } = await signIn.mfa.sendEmailCode();
    if (error) return fail(error);
    setMessage({ text: t("emailAuth.codeResent"), tone: "info" });
  };

  const startOver = async () => {
    await signIn.reset();
    setCode("");
    setMessage(null);
    setStep("credentials");
  };

  if (step === "verify") {
    return (
      <EmailAuthScreen
        title={t("emailAuth.verifyTitle")}
        subtitle={t("emailAuth.verifySubtitle", { email: email.trim() })}
        illustration={<EmailCodeIllustration />}
        onBack={startOver}
      >
        <CodeField value={code} onChangeText={setCode} onSubmit={submitCode} />
        <FormMessageText message={message} />
        <PrimaryButton label={t("emailAuth.verify")} loading={busy} onPress={submitCode} />
        <View className="items-center gap-4">
          <TextLink label={t("emailAuth.resend")} onPress={resendCode} disabled={busy} />
          <TextLink label={t("emailAuth.useDifferentEmail")} onPress={startOver} disabled={busy} />
        </View>
      </EmailAuthScreen>
    );
  }

  return (
    <EmailAuthScreen
      title={t("emailAuth.signInTitle")}
      subtitle={t("emailAuth.signInSubtitle")}
      footer={
        <PromptLink
          prompt={t("emailAuth.noAccount")}
          label={t("emailAuth.signUpLink")}
          onPress={() => router.replace({ pathname: "/sign-up-email", params: { email: email.trim() } })}
        />
      }
    >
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
      <View className="gap-3">
        <PasswordField
          label={t("emailAuth.passwordLabel")}
          value={password}
          onChangeText={setPassword}
          placeholder={t("emailAuth.signInPasswordPlaceholder")}
          textContentType="password"
          autoComplete="password"
          returnKeyType="go"
          onSubmitEditing={submitCredentials}
        />
        <View className="items-end">
          <TextLink
            label={t("emailAuth.forgotPassword")}
            disabled={busy}
            onPress={() => router.push({ pathname: "/forgot-password", params: { email: email.trim() } })}
          />
        </View>
      </View>

      <CheckboxRow label={t("emailAuth.rememberMe")} checked={remember} onChange={setRemember} />
      <FormMessageText message={message} />
      <PrimaryButton label={t("emailAuth.signIn")} loading={busy} onPress={submitCredentials} />
    </EmailAuthScreen>
  );
}
