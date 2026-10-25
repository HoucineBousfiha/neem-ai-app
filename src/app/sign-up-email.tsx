import { useAuth, useSignUp } from "@clerk/expo";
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
import { rememberMeDefault, rememberSignIn } from "@/lib/remember-me";

/**
 * - details: name, email, password and its repeat.
 * - verify: confirm the email with the code Clerk sent. No session exists until this succeeds.
 */
type Step = "details" | "verify";

export default function EmailSignUp() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ email?: string }>();
  const { signUp, fetchStatus } = useSignUp();

  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState(params.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [remember, setRemember] = useState(rememberMeDefault);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<FormMessage | null>(null);
  // Signed in: the app moves on to the welcome screen in this same render.
  const { isSignedIn } = useAuth();
  const busy = fetchStatus === "fetching" || !!isSignedIn;

  const fail = (error: unknown) =>
    setMessage({ text: t(authErrorMessageKey(error), { min: PASSWORD_MIN_LENGTH }), tone: "error" });
  const failWith = (key: "nameRequired" | "passwordMismatch") =>
    setMessage({ text: t(`authErrors.${key}`), tone: "error" });

  const submitDetails = async () => {
    setMessage(null);
    if (!name.trim()) return failWith("nameRequired");
    if (password !== confirmPassword) return failWith("passwordMismatch");

    // The name is stored as Clerk's first name: display only, never a sign-in identifier.
    const { error } = await signUp.password({ emailAddress: email.trim(), password, firstName: name.trim() });
    if (error) return fail(error);

    if (signUp.status === "missing_requirements" && signUp.unverifiedFields.includes("email_address")) {
      const { error: sendError } = await signUp.verifications.sendEmailCode();
      if (sendError) return fail(sendError);
      return setStep("verify");
    }
    // Email verification is required on this instance, so the account can't be complete yet.
    fail(null);
  };

  // Finalizing activates the session; the root layout's guards then show the home screen.
  const submitCode = async () => {
    setMessage(null);
    const { error } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
    if (error) return fail(error);
    if (signUp.status === "complete") {
      rememberSignIn(remember, email);
      return void (await signUp.finalize());
    }
    fail(null);
  };

  const resendCode = async () => {
    setMessage(null);
    const { error } = await signUp.verifications.sendEmailCode();
    if (error) return fail(error);
    setMessage({ text: t("emailAuth.codeResent"), tone: "info" });
  };

  // Keeps what was typed, so changing only the email is quick.
  const editDetails = async () => {
    await signUp.reset();
    setCode("");
    setMessage(null);
    setStep("details");
  };

  if (step === "verify") {
    return (
      <EmailAuthScreen
        title={t("emailAuth.verifyTitle")}
        subtitle={t("emailAuth.verifySubtitle", { email: email.trim() })}
        illustration={<EmailCodeIllustration />}
        onBack={editDetails}
      >
        <CodeField value={code} onChangeText={setCode} onSubmit={submitCode} />
        <FormMessageText message={message} />
        <PrimaryButton label={t("emailAuth.verify")} loading={busy} onPress={submitCode} />
        <View className="items-center gap-4">
          <TextLink label={t("emailAuth.resend")} onPress={resendCode} disabled={busy} />
          <TextLink label={t("emailAuth.useDifferentEmail")} onPress={editDetails} disabled={busy} />
        </View>
      </EmailAuthScreen>
    );
  }

  return (
    <EmailAuthScreen
      title={t("emailAuth.signUpTitle")}
      subtitle={t("emailAuth.signUpSubtitle")}
      footer={
        <PromptLink
          prompt={t("emailAuth.haveAccount")}
          label={t("emailAuth.signInLink")}
          onPress={() => router.replace({ pathname: "/sign-in-email", params: { email: email.trim() } })}
        />
      }
    >
      <TextField
        label={t("emailAuth.nameLabel")}
        icon={{ ios: "person", android: "person" }}
        value={name}
        onChangeText={setName}
        placeholder={t("emailAuth.namePlaceholder")}
        textContentType="givenName"
        autoComplete="given-name"
        autoCapitalize="words"
        returnKeyType="next"
      />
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
      <PasswordField
        label={t("emailAuth.passwordLabel")}
        value={password}
        onChangeText={setPassword}
        placeholder={t("emailAuth.newPasswordPlaceholder", { min: PASSWORD_MIN_LENGTH })}
        textContentType="newPassword"
        autoComplete="new-password"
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
        onSubmitEditing={submitDetails}
      />

      <CheckboxRow label={t("emailAuth.rememberMe")} checked={remember} onChange={setRemember} />
      <FormMessageText message={message} />

      {/* Mount point for Clerk's bot protection on sign-up. */}
      <View nativeID="clerk-captcha" />

      <PrimaryButton label={t("emailAuth.signUp")} loading={busy} onPress={submitDetails} />
    </EmailAuthScreen>
  );
}
