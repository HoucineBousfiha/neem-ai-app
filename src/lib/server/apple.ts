// Server-only: Sign in with Apple token revocation on account deletion (App Store Review
// Guideline 5.1.1(v), Apple TN3194). Clerk doesn't revoke Apple's grant when a user is deleted, and
// its native sign-in keeps no Apple refresh token, so the app asks Apple for a fresh authorization
// code when the user deletes their account, and this module trades it for a token and revokes it.
//
// Needs APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY (the .p8 key with Sign in with Apple
// enabled; PEM, `\n` escapes allowed). APPLE_CLIENT_ID defaults to the iOS bundle id. Unset: no revocation.

const teamId = process.env.APPLE_TEAM_ID;
const keyId = process.env.APPLE_KEY_ID;
const privateKey = process.env.APPLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
const clientId = process.env.APPLE_CLIENT_ID || "com.houcine-expo.neem-ai-app";

export const appleRevocationConfigured = !!(teamId && keyId && privateKey);

const APPLE = "https://appleid.apple.com";

const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const encodeJson = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));

/** The client secret Apple's token endpoints take: an ES256 JWT signed with the .p8 key, valid 5 minutes. */
async function clientSecret() {
  const pem = privateKey!.replace(/-----(BEGIN|END) PRIVATE KEY-----|\s/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Buffer.from(pem, "base64"), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const input = `${encodeJson({ alg: "ES256", kid: keyId })}.${encodeJson({ iss: teamId, iat: now, exp: now + 300, aud: APPLE, sub: clientId })}`;
  // Web Crypto signs ECDSA as r‖s, the form JWS expects.
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(input));
  return `${input}.${base64url(new Uint8Array(signature))}`;
}

async function post(path: string, form: Record<string, string>) {
  return fetch(`${APPLE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
  });
}

/** The Apple user id (`sub`) an id_token is for. Read without verifying: it comes straight from Apple over TLS. */
function idTokenSubject(idToken: unknown) {
  if (typeof idToken !== "string") return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString()) as { sub?: unknown };
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export type AppleRevocation = "revoked" | "not_configured" | "other_apple_id" | "failed";

/**
 * Trades the app's fresh authorization code for a token and revokes it, which ends Neem's Sign in
 * with Apple grant for that Apple ID. Only for the Apple ID linked to the account being deleted
 * (`appleUserId`): the sheet could have been answered with another one. Never throws.
 */
export async function revokeAppleAuthorization(code: string, appleUserId: string): Promise<AppleRevocation> {
  if (!appleRevocationConfigured) return "not_configured";
  try {
    const secret = await clientSecret();
    const tokenResponse = await post("/auth/token", { client_id: clientId, client_secret: secret, code, grant_type: "authorization_code" });
    if (!tokenResponse.ok) {
      console.error(`Apple token exchange failed: ${tokenResponse.status} ${await tokenResponse.text().catch(() => "")}`);
      return "failed";
    }
    const tokens = (await tokenResponse.json()) as { refresh_token?: string; access_token?: string; id_token?: string };
    if (idTokenSubject(tokens.id_token) !== appleUserId) return "other_apple_id";

    const [token, hint] = tokens.refresh_token ? [tokens.refresh_token, "refresh_token"] : [tokens.access_token, "access_token"];
    if (!token) return "failed";
    const revokeResponse = await post("/auth/revoke", { client_id: clientId, client_secret: secret, token, token_type_hint: hint });
    if (!revokeResponse.ok) {
      console.error(`Apple token revocation failed: ${revokeResponse.status}`);
      return "failed";
    }
    return "revoked";
  } catch (err) {
    console.error("Apple token revocation failed:", err instanceof Error ? err.message : err);
    return "failed";
  }
}
