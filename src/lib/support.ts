import Constants from "expo-constants";
import * as Device from "expo-device";
import { Linking, Platform, Share } from "react-native";

import { currentLanguage } from "@/i18n";
import { openLegalPage } from "@/lib/legal";

// Support contacts and store links, set per environment in .env (see .env.example):
//   EXPO_PUBLIC_SUPPORT_EMAIL, EXPO_PUBLIC_PRIVACY_EMAIL, EXPO_PUBLIC_WEBSITE_URL, EXPO_PUBLIC_APP_STORE_ID
const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
const PRIVACY_EMAIL = process.env.EXPO_PUBLIC_PRIVACY_EMAIL;
const WEBSITE_URL = process.env.EXPO_PUBLIC_WEBSITE_URL;
const APP_STORE_ID = process.env.EXPO_PUBLIC_APP_STORE_ID;
const ANDROID_PACKAGE = Constants.expoConfig?.android?.package;

const VERSION = Constants.expoConfig?.version ?? "?";

/** What support needs to reproduce a problem, in English (it's read by the team, not the user). */
function diagnostics(userId: string | null | undefined) {
  return [
    `App: Neem ${VERSION} (${Constants.nativeBuildVersion ?? "dev"})`,
    `Device: ${Device.modelName ?? "unknown"}, ${Platform.OS} ${Device.osVersion ?? ""}`.trim(),
    `Language: ${currentLanguage()}`,
    `Account: ${userId ?? "signed out"}`,
  ].join("\n");
}

async function openMail(to: string, subject: string, body: string) {
  const url = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  await Linking.openURL(url);
}

/**
 * "Report a problem": the user's mail app, with the device and app details filled in under a
 * space for their description. Without a support address (or a mail app), the Help page instead.
 */
export async function reportProblem(userId: string | null | undefined, subject: string, prompt: string) {
  if (!SUPPORT_EMAIL) return openLegalPage("support");
  try {
    await openMail(SUPPORT_EMAIL, subject, `${prompt}\n\n\n—\n${diagnostics(userId)}`);
  } catch {
    openLegalPage("support");
  }
}

/** "Request a copy of my data": an email to the privacy address from the user's own mail app. */
export async function requestDataCopy(userId: string | null | undefined, subject: string, body: string) {
  const to = PRIVACY_EMAIL ?? SUPPORT_EMAIL;
  if (!to) return openLegalPage("privacy");
  try {
    await openMail(to, subject, `${body}\n\n—\nAccount: ${userId ?? "unknown"}`);
  } catch {
    openLegalPage("privacy");
  }
}

/**
 * The store's "write a review" page. Apple asks that a button open this page rather than the
 * in-app rating prompt (that one is for after a moment of value, never from a button). Null until
 * the app has a store listing to point at (on iOS, EXPO_PUBLIC_APP_STORE_ID).
 */
export const reviewUrl: string | null =
  Platform.OS === "ios"
    ? APP_STORE_ID
      ? `https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`
      : null
    : Platform.OS === "android" && ANDROID_PACKAGE
      ? `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}&showAllReviews=true`
      : null;

/** The app's store page (for "Update Neem"); the website until the iOS listing exists. */
export const storeUrl: string | null =
  Platform.OS === "ios"
    ? APP_STORE_ID
      ? `https://apps.apple.com/app/id${APP_STORE_ID}`
      : (WEBSITE_URL ?? null)
    : Platform.OS === "android" && ANDROID_PACKAGE
      ? `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`
      : (WEBSITE_URL ?? null);

export function rateApp() {
  if (reviewUrl) void Linking.openURL(reviewUrl);
}

/** The share sheet with a short note and the website (or the store page). */
export async function shareApp(message: string) {
  const link = WEBSITE_URL ?? (APP_STORE_ID ? `https://apps.apple.com/app/id${APP_STORE_ID}` : null);
  try {
    // iOS shares the link as a link (with a preview); Android only takes text.
    if (!link) await Share.share({ message });
    else if (Platform.OS === "ios") await Share.share({ message, url: link });
    else await Share.share({ message: `${message} ${link}` });
  } catch {
    // Dismissed or unavailable: nothing to do.
  }
}

export const appVersion = VERSION;
