import { readPreferences, writePreferences } from "@/lib/preferences";

// "Remember me" on the email sign-in and sign-up screens. On: the email is filled in next time and
// the session stays, as before. Off: the email is forgotten and the next launch signs out first
// (the root layout), for a shared phone. The password is never stored by the app.

/** The email to fill in on the sign-in screen, when the last email sign-in chose to be remembered. */
export const rememberedEmail = () => readPreferences().rememberedEmail ?? "";

/** The box starts as the last email sign-in left it (on by default). */
export const rememberMeDefault = () => readPreferences().forgetSessionOnLaunch !== true;

/** Saves the choice once an email sign-in or sign-up succeeds. */
export function rememberSignIn(remember: boolean, email: string) {
  writePreferences(remember ? { rememberedEmail: email.trim(), forgetSessionOnLaunch: false } : { rememberedEmail: undefined, forgetSessionOnLaunch: true });
}

/** Apple and Google sign-ins have no box: they always stay signed in. */
export const keepSessionOnLaunch = () => writePreferences({ forgetSessionOnLaunch: false });
