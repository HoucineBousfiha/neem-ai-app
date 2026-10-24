import type { MinimumVersions } from "@/lib/app-version";

/**
 * The oldest store version of the app that still works with this server, per platform (no sign-in
 * needed: the welcome screen checks it too). Set MIN_APP_VERSION_IOS / MIN_APP_VERSION_ANDROID
 * (e.g. "1.2.0") when a release changes the API in a way older installs can't follow; unset means
 * every version is fine.
 */
export function GET() {
  const body: MinimumVersions = {
    ios: process.env.MIN_APP_VERSION_IOS?.trim() || null,
    android: process.env.MIN_APP_VERSION_ANDROID?.trim() || null,
  };
  // Short cache: raising the minimum reaches open apps within minutes.
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=300" } });
}
