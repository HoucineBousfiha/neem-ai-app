"use client";

import { useClerk } from "@clerk/nextjs";
import Link from "next/link";
import { useId, useRef, useState } from "react";

import { PASSWORD_MIN } from "@/components/account/flow";
import { ApiError } from "@/lib/market/api";
import { accountFetch, useResource } from "@/lib/market/resource";

import { useMarket } from "../context";
import { Dialog } from "../dialog";
import { CARD, FIELD, PRIMARY, SECONDARY, Skeleton, TEXT_LINK } from "../parts";
import { AccountFrame, SignInCard } from "./account-frame";
import { Avatar } from "./avatar";
import { useMember } from "./member";
import { usePersonal } from "./personal";

type Member = Extract<ReturnType<typeof useMember>, { status: "member" }>;

/** The account itself: name and photo, password, the data, leaving. Language and appearance are in the bar at the top of every page. */
export function SettingsPage() {
  const { t, web } = useMarket();
  const member = useMember();
  return (
    <AccountFrame title={t("settings.title")}>
      {member.status === "loading" ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : member.status === "guest" ? (
        <div className="space-y-4">
          <SignInCard title={web("guestTitle")} body={t("profile.guestBody")} />
          <City />
        </div>
      ) : (
        <div className="max-w-[720px] space-y-4">
          <Name member={member} />
          <City />
          <Password member={member} />
          <Data member={member} />
        </div>
      )}
    </AccountFrame>
  );
}

const Block = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className={`${CARD} p-5 sm:p-6`}>
    <h2 className="mb-4 text-[17px] font-semibold text-heading">{title}</h2>
    {children}
  </section>
);

function Name({ member }: { member: Member }) {
  const { web, notify } = useMarket();
  const p = usePersonal();
  const { user } = member;
  const file = useRef<HTMLInputElement>(null);
  const [first, setFirst] = useState(user.firstName ?? "");
  const [last, setLast] = useState(user.lastName ?? "");
  // The new photo shows at once, while it is sent.
  const [preview, setPreview] = useState<string | null>(null);
  const changed = first.trim() !== (user.firstName ?? "") || last.trim() !== (user.lastName ?? "");

  const save = async () => {
    notify({ id: "name", tone: "good", title: web("nameSaved") });
    try {
      await user.update({ firstName: first.trim(), lastName: last.trim() });
    } catch {
      notify({ id: "name", tone: "bad", title: p("editProfile.nameFailed") });
    }
  };
  const photo = async (chosen: File | null) => {
    const shown = chosen && URL.createObjectURL(chosen);
    setPreview(shown);
    try {
      await user.setProfileImage({ file: chosen });
      notify({ id: "photo", tone: "good", title: web("photoSaved") });
    } catch {
      notify({ id: "photo", tone: "bad", title: p("editProfile.photoFailed") });
    }
    setPreview(null);
    if (shown) URL.revokeObjectURL(shown);
  };

  return (
    <Block title={web("nameTitle")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {preview ? (
          // A photo just chosen on this device.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="size-[72px] rounded-full object-cover" />
        ) : (
          <Avatar name={member.firstName} photo={member.photo} size={72} />
        )}
        <div className="flex flex-wrap items-center gap-x-4">
          <button type="button" onClick={() => file.current?.click()} className={SECONDARY}>
            {p("editProfile.choosePhoto")}
          </button>
          {member.photo && (
            <button type="button" onClick={() => void photo(null)} className="h-11 px-1 text-[14px] font-medium text-foreground-muted hover:text-heading">
              {p("editProfile.removePhoto")}
            </button>
          )}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          aria-label={p("editProfile.choosePhoto")}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = "";
            if (chosen) void photo(chosen);
          }}
        />
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (changed && first.trim()) void save();
        }}
        className="mt-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("editProfile.firstName")}>
            <input value={first} onChange={(event) => setFirst(event.target.value)} dir="auto" maxLength={60} autoComplete="given-name" placeholder={p("editProfile.firstNamePlaceholder")} className={`${FIELD} rtl:text-right`} />
          </Field>
          <Field label={p("editProfile.lastName")}>
            <input value={last} onChange={(event) => setLast(event.target.value)} dir="auto" maxLength={60} autoComplete="family-name" placeholder={p("editProfile.lastNamePlaceholder")} className={`${FIELD} rtl:text-right`} />
          </Field>
        </div>
        <div className="mt-4 text-[14px]">
          <p className="font-medium text-heading">{p("editProfile.email")}</p>
          <p className="mt-1 text-foreground">{member.email ? <bdi dir="ltr">{member.email}</bdi> : p("editProfile.hiddenEmail")}</p>
          <p className="mt-0.5 text-[13px] text-foreground-muted">{p("editProfile.emailHint")}</p>
        </div>
        <button type="submit" disabled={!changed || !first.trim()} className={`${PRIMARY} mt-5`}>
          {web("save")}
        </button>
      </form>
    </Block>
  );
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block">
    <span className="mb-1.5 block text-[14px] font-medium text-heading">{label}</span>
    {children}
  </label>
);

function City() {
  const { t, web, areaLabel, cityName, chooseCities } = useMarket();
  return (
    <section className={`${CARD} flex items-center justify-between gap-4 p-5 sm:px-6`}>
      <div>
        <h2 className="text-[17px] font-semibold text-heading">{t("city.title")}</h2>
        <p className="mt-0.5 text-[14.5px] text-foreground-muted">
          {areaLabel} · {t("city.ordersGoTo", { city: cityName })}
        </p>
      </div>
      <button type="button" onClick={chooseCities} className={SECONDARY}>
        {web("cityChange")}
      </button>
    </section>
  );
}

/** Only for an account that signs in with one; the others use Google, Apple or an email code. */
function Password({ member }: { member: Member }) {
  const { web, auth, notify } = useMarket();
  const p = usePersonal();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const said = useId();
  if (!member.user.passwordEnabled) return null;
  const { errors } = auth.app;
  const min = (text: string) => text.replace("{{min}}", String(PASSWORD_MIN));

  const save = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    const [currentPassword, newPassword] = [String(data.get("current")), String(data.get("next"))];
    if (newPassword.length < PASSWORD_MIN) return setProblem(min(errors.passwordTooShort));
    setBusy(true);
    setProblem(null);
    try {
      await accountFetch("me/password", { method: "POST", json: { currentPassword, newPassword } });
      setOpen(false);
      notify({ id: "password", tone: "good", title: p("changePassword.updated") });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      setProblem(
        code === "form_password_incorrect" ? errors.incorrectPassword : code === "form_password_pwned" ? errors.passwordPwned : code === "too_many_requests" ? errors.tooManyRequests : code?.startsWith("form_password") ? min(errors.passwordTooShort) : errors.generic,
      );
    }
    setBusy(false);
  };

  return (
    <section className={`${CARD} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="max-sm:w-full">
          <h2 className="text-[17px] font-semibold text-heading">{p("editProfile.passwordTitle")}</h2>
          <p className="mt-0.5 text-[14px] text-foreground-muted">{p("editProfile.changePasswordHint")}</p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            setProblem(null);
            setOpen(!open);
          }}
          className={`${SECONDARY} shrink-0`}>
          {open ? p("editProfile.cancel") : p("editProfile.changePassword")}
        </button>
      </div>
      {open && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) void save(event.currentTarget);
          }}
          className="mt-5 max-w-[400px] space-y-4">
          <input type="email" hidden readOnly autoComplete="username" value={member.email ?? ""} />
          <Field label={p("changePassword.currentLabel")}>
            <input name="current" type="password" autoComplete="current-password" aria-describedby={said} className={FIELD} />
          </Field>
          <Field label={p("changePassword.newLabel")}>
            <input name="next" type="password" autoComplete="new-password" placeholder={min(p("changePassword.newPlaceholder"))} aria-describedby={said} className={FIELD} />
          </Field>
          <p id={said} role="status" className="text-[14px] font-medium text-danger empty:hidden">
            {problem}
          </p>
          <p className="text-[13px] text-foreground-muted">{min(p("changePassword.subtitle"))}</p>
          <button type="submit" aria-disabled={busy} className={`${PRIMARY} aria-disabled:opacity-60`}>
            {web("save")}
          </button>
        </form>
      )}
    </section>
  );
}

/** A copy of everything, and leaving for good. */
function Data({ member }: { member: Member }) {
  const { web, href, locale, notify, report } = useMarket();
  const p = usePersonal();
  const { signOut } = useClerk();
  const me = useResource<{ isPro: boolean }>("me");
  const [asking, setAsking] = useState(false);

  const copy = async () => {
    notify({ id: "copy", tone: "good", title: p("privacyCenter.dataCopySent"), body: member.email ? p("privacyCenter.dataCopySentBody", { email: `\u2068${member.email}\u2069` }) : undefined });
    try {
      await accountFetch("me/data-copy", { method: "POST", json: { locale } });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      notify(
        code === "too_many"
          ? { id: "copy", tone: "bad", title: p("privacyCenter.dataCopyTooMany"), body: p("privacyCenter.dataCopyTooManyBody") }
          : { id: "copy", tone: "bad", title: p("privacyCenter.dataCopyFailed"), body: code === "no_email" ? p("privacyCenter.dataCopyNoEmail") : undefined },
      );
    }
  };
  const remove = async () => {
    setAsking(false);
    try {
      await accountFetch("me", { method: "DELETE", json: {} });
    } catch {
      return notify({ id: "account", tone: "bad", title: p("profile.deleteFailed") });
    }
    notify({ id: "account", tone: "info", title: web("deleting"), body: web("deletingBody") });
    await signOut({ redirectUrl: href("/market") });
  };

  const row = "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 first:pt-0 last:pb-0";
  return (
    <>
      <Block title={web("dataSection")}>
        <div className="divide-y divide-line">
          <div className={row}>
            <div className="min-w-0 flex-1 basis-[260px]">
              <p className="text-[15px] font-medium text-heading">{p("privacyCenter.dataCopy")}</p>
              <p className="mt-0.5 text-[13.5px] text-foreground-muted">{p("privacyCenter.dataCopyHint")}</p>
            </div>
            <button type="button" onClick={() => void copy()} className={SECONDARY}>
              {web("dataAsk")}
            </button>
          </div>
          <div className={row}>
            <div className="min-w-0 flex-1 basis-[260px]">
              <p className="text-[15px] font-medium text-heading">{p("profile.deleteAccount")}</p>
              <p className="mt-0.5 text-[13.5px] text-foreground-muted">{p("privacyCenter.deleteHint")}</p>
            </div>
            <button type="button" onClick={() => setAsking(true)} className={`${SECONDARY} text-danger`}>
              {p("profile.deleteConfirm")}
            </button>
          </div>
        </div>
      </Block>
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <button type="button" onClick={() => void signOut({ redirectUrl: href("/market") })} className={`min-h-11 px-1 text-[15px] ${TEXT_LINK}`}>
          {web("signOut")}
        </button>
        <div className="flex flex-wrap gap-x-6">
          <button type="button" onClick={() => report({ kind: "general", subject: null })} className="min-h-11 px-1 text-[14px] text-foreground-muted hover:text-heading">
            {p("menu.reportProblem")}
          </button>
          <Link href={href("/privacy")} className="flex min-h-11 items-center px-1 text-[14px] text-foreground-muted hover:text-heading">
            {p("menu.privacyPolicy")}
          </Link>
        </div>
      </div>
      <Dialog
        open={asking}
        title={p("profile.deleteConfirmTitle")}
        onClose={() => setAsking(false)}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setAsking(false)} className={SECONDARY}>
              {p("profile.cancel")}
            </button>
            <button type="button" onClick={() => void remove()} className={`${SECONDARY} text-danger`}>
              {p("profile.deleteConfirm")}
            </button>
          </div>
        }>
        <p className="text-[15px] leading-relaxed text-foreground">{p("profile.deleteConfirmMessage")}</p>
        {me.data?.isPro && <p className="mt-3 text-[14px] leading-relaxed text-foreground-muted">{p("profile.deleteSubscriptionNote")}</p>}
      </Dialog>
    </>
  );
}
