import { useSession, useUser } from "@clerk/expo";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { CodeField, type FormMessage, FormMessageText, TextLink } from "@/components/auth/form-bits";
import { PasswordField } from "@/components/auth/password-field";
import { GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { authErrorMessageKey, clerkErrorCode, PASSWORD_MIN_LENGTH } from "@/lib/auth-errors";

/**
 * - current: the current password and the new one (twice).
 * - code: the current password is forgotten; a code sent to the account's email proves it's them
 *   (Clerk session reverification), so the server accepts a new password without the old one.
 * - new: after the code, the new password (twice).
 * The server (POST /api/me/password) sets it through Clerk and signs out the other devices.
 */
type Step = "current" | "code" | "new";

export default function ChangePassword() {
  const { t } = useTranslation();
  const { user } = useUser();
  const { session } = useSession();
  const api = useApi();

  const [step, setStep] = useState<Step>("current");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<FormMessage | null>(null);
  // Password changes and codes need Clerk's answer before anything can happen (rule 6's exception).
  const [busy, setBusy] = useState(false);

  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const fail = (error: unknown) =>
    setMessage({ text: t(authErrorMessageKey(error), { min: PASSWORD_MIN_LENGTH }), tone: "error" });
  const failWith = (key: "passwordTooShort" | "passwordMismatch") =>
    setMessage({ text: t(`authErrors.${key}`, { min: PASSWORD_MIN_LENGTH }), tone: "error" });

  /** Clerk emails a code to the account's address; the session's next token then says it was just proven. */
  const sendCode = async () => {
    if (!session) return fail(null);
    const verification = await session.startVerification({ level: "first_factor" });
    const factor = verification.supportedFirstFactors?.find((f) => f.strategy === "email_code");
    if (!factor || factor.strategy !== "email_code") return fail(null);
    await session.prepareFirstFactorVerification({ strategy: "email_code", emailAddressId: factor.emailAddressId });
    setCode("");
    setStep("code");
  };

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setMessage(null);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      if (next.length < PASSWORD_MIN_LENGTH) return failWith("passwordTooShort");
      if (next !== repeat) return failWith("passwordMismatch");
      try {
        await api("/api/me/password", {
          method: "POST",
          json: step === "current" ? { currentPassword: current, newPassword: next } : { newPassword: next },
        });
      } catch (err) {
        // The code was verified too long ago: prove it again.
        if (clerkErrorCode(err) === "reverification_required") {
          await sendCode();
          return setMessage({ text: t("authErrors.reverifyAgain"), tone: "info" });
        }
        throw err;
      }
      router.back();
      alerts.success(t("changePassword.updated"));
    });

  const verify = () =>
    run(async () => {
      if (!session) return fail(null);
      const verification = await session.attemptFirstFactorVerification({ strategy: "email_code", code: code.trim() });
      if (verification.status !== "complete") return fail(null);
      // A fresh session token carries the verification; the password route reads it.
      await session.getToken({ skipCache: true });
      setNext("");
      setRepeat("");
      setStep("new");
    });

  const resend = () =>
    run(async () => {
      await sendCode();
      setMessage({ text: t("changePassword.codeResent"), tone: "info" });
    });

  const newPasswordFields = (
    <>
      <PasswordField
        label={t("changePassword.newLabel")}
        value={next}
        onChangeText={setNext}
        placeholder={t("changePassword.newPlaceholder", { min: PASSWORD_MIN_LENGTH })}
        textContentType="newPassword"
        autoComplete="new-password"
        returnKeyType="next"
      />
      <PasswordField
        label={t("changePassword.repeatLabel")}
        value={repeat}
        onChangeText={setRepeat}
        placeholder={t("changePassword.repeatPlaceholder")}
        textContentType="newPassword"
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={save}
      />
    </>
  );

  if (step === "code") {
    return (
      <Subpage
        title={t("changePassword.codeTitle")}
        subtitle={t("changePassword.codeSubtitle", { email })}
        backLabel={t("changePassword.back")}
        footer={<PrimaryButton label={t("changePassword.verify")} loading={busy} onPress={verify} disabled={code.trim().length < 6} />}
      >
        <View className="mt-7 gap-5">
          <CodeField value={code} onChangeText={setCode} onSubmit={verify} />
          <FormMessageText message={message} />
          <View className="items-center gap-4">
            <TextLink label={t("changePassword.resend")} onPress={resend} disabled={busy} />
            <TextLink
              label={t("changePassword.useCurrent")}
              onPress={() => {
                setMessage(null);
                setStep("current");
              }}
              disabled={busy}
            />
          </View>
        </View>
      </Subpage>
    );
  }

  return (
    <Subpage
      title={step === "new" ? t("changePassword.newTitle") : t("changePassword.title")}
      subtitle={step === "new" ? t("changePassword.newSubtitle") : t("changePassword.subtitle", { min: PASSWORD_MIN_LENGTH })}
      backLabel={t("changePassword.back")}
      footer={
        <PrimaryButton
          label={t("changePassword.save")}
          icon={{ ios: "checkmark", android: "check" }}
          loading={busy}
          onPress={save}
          disabled={!next || !repeat || (step === "current" && !current)}
        />
      }
    >
      <GlassSurface radius={26} className="mt-7 gap-5 p-5">
        {step === "current" && (
          <View className="gap-3">
            <PasswordField
              label={t("changePassword.currentLabel")}
              value={current}
              onChangeText={setCurrent}
              placeholder={t("changePassword.currentPlaceholder")}
              textContentType="password"
              autoComplete="password"
              returnKeyType="next"
            />
            <View className="items-end">
              <TextLink label={t("changePassword.forgot")} onPress={() => run(sendCode)} disabled={busy} />
            </View>
          </View>
        )}
        {newPasswordFields}
      </GlassSurface>
      <View className="mt-4 px-2">
        <FormMessageText message={message} />
      </View>
    </Subpage>
  );
}
