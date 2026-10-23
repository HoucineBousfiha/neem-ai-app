import { useSignIn } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { EmailAuthScreen } from "@/components/auth/email-auth-screen";
import { EmailCodeIllustration } from "@/components/auth/email-code-illustration";
import { CodeField, type FormMessage, FormMessageText, TextLink } from "@/components/auth/form-bits";
import { PasswordField } from "@/components/auth/password-field";
import { TextField } from "@/components/auth/text-field";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { authErrorMessageKey, PASSWORD_MIN_LENGTH } from "@/lib/auth-errors";

/**
 * - email: which account to reset.
 * - verify: prove access to the inbox with the emailed code.
 * - password: choose the new password; saving it signs the user in.
 */
type Step = "email" | "verify" | "password";

export default function ForgotPassword() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ email?: string }>();
  const { signIn, fetchStatus } = useSignIn();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(params.email ?? "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<FormMessage | null>(null);
  const busy = fetchStatus === "fetching";

  const fail = (error: unknown) =>
    setMessage({ text: t(authErrorMessageKey(error), { min: PASSWORD_MIN_LENGTH }), tone: "error" });

  const sendCode = async () => {
    setMessage(null);
    const { error } = await signIn.create({ identifier: email.trim() });
    if (error) return fail(error);

    // Accounts made with Google or Apple have no password to reset.
    if (!signIn.supportedFirstFactors?.some((f) => f.strategy === "reset_password_email_code")) {
      await signIn.reset();
      return setMessage({ text: t("authErrors.socialAccount"), tone: "error" });
    }

    const { error: sendError } = await signIn.resetPasswordEmailCode.sendCode();
    if (sendError) return fail(sendError);
    setStep("verify");
  };

  const verifyCode = async () => {
    setMessage(null);
    const { error } = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
    if (error) return fail(error);
    if (signIn.status === "needs_new_password") return setStep("password");
    fail(null);
  };

  const resendCode = async () => {
    setMessage(null);
    const { error } = await signIn.resetPasswordEmailCode.sendCode();
    if (error) return fail(error);
    setMessage({ text: t("emailAuth.codeResent"), tone: "info" });
  };

  const savePassword = async () => {
    setMessage(null);
    if (password !== confirmPassword) return setMessage({ text: t("authErrors.passwordMismatch"), tone: "error" });

    const { error } = await signIn.resetPasswordEmailCode.submitPassword({ password, signOutOfOtherSessions: true });
    if (error) return fail(error);

    // Finalizing activates the session; the root layout's guards then show the home screen.
    if (signIn.status === "complete") return void (await signIn.finalize());

    // The account also asks for a second factor: the password is saved, so finish on the sign-in screen.
    await signIn.reset();
    router.replace({ pathname: "/sign-in-email", params: { email: email.trim(), notice: "passwordUpdated" } });
  };

  const startOver = async () => {
    await signIn.reset();
    setCode("");
    setPassword("");
    setConfirmPassword("");
    setMessage(null);
    setStep("email");
  };

  if (step === "verify") {
    return (
      <EmailAuthScreen
        title={t("emailAuth.verifyTitle")}
        subtitle={t("emailAuth.verifySubtitle", { email: email.trim() })}
        illustration={<EmailCodeIllustration />}
        onBack={startOver}
      >
        <CodeField value={code} onChangeText={setCode} onSubmit={verifyCode} />
        <FormMessageText message={message} />
        <PrimaryButton label={t("emailAuth.verify")} loading={busy} onPress={verifyCode} />
        <View className="items-center gap-4">
          <TextLink label={t("emailAuth.resend")} onPress={resendCode} disabled={busy} />
          <TextLink label={t("emailAuth.useDifferentEmail")} onPress={startOver} disabled={busy} />
        </View>
      </EmailAuthScreen>
    );
  }

  if (step === "password") {
    return (
      <EmailAuthScreen
        title={t("emailAuth.newPasswordTitle")}
        subtitle={t("emailAuth.newPasswordSubtitle")}
        onBack={startOver}
      >
        <PasswordField
          label={t("emailAuth.newPasswordLabel")}
          value={password}
          onChangeText={setPassword}
          placeholder={t("emailAuth.newPasswordPlaceholder", { min: PASSWORD_MIN_LENGTH })}
          textContentType="newPassword"
          autoComplete="new-password"
          autoFocus
          returnKeyType="next"
        />
        <PasswordField
          label={t("emailAuth.confirmPasswordLabel")}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder={t("emailAuth.confirmPasswordPlaceholder")}
          textContentType="newPassword"
          autoComplete="new-password"
          returnKeyType="go"
          onSubmitEditing={savePassword}
        />
        <FormMessageText message={message} />
        <PrimaryButton label={t("emailAuth.savePassword")} loading={busy} onPress={savePassword} />
      </EmailAuthScreen>
    );
  }

  return (
    <EmailAuthScreen title={t("emailAuth.resetTitle")} subtitle={t("emailAuth.resetSubtitle")}>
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
        autoFocus={!email}
        returnKeyType="send"
        onSubmitEditing={sendCode}
      />
      <FormMessageText message={message} />
      <PrimaryButton label={t("emailAuth.sendCode")} loading={busy} onPress={sendCode} />
    </EmailAuthScreen>
  );
}
