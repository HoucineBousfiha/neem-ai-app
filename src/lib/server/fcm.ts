// Server-only: import from API routes and Inngest functions, never from app screens.
//
// Firebase Cloud Messaging (HTTP v1 API) for routine reminders, with a service account from .env:
// FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY. No Firebase SDK: the OAuth token
// is signed with WebCrypto, so this runs wherever the API routes run.

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
// .env files keep the key on one line, with "\n" for each line break. Keys copied from the service
// account JSON can arrive with "\\n" or in quotes instead; any of those forms works.
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim()
  .replace(/^(["'])([\s\S]*)\1$/, "$2")
  .replace(/\\+n/g, "\n");

export const fcmConfigured = Boolean(projectId && clientEmail && privateKey);

const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

let cachedToken: { value: string; expiresAt: number } | null = null;

const base64Url = (bytes: Uint8Array | string) =>
  Buffer.from(bytes).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

async function signingKey() {
  const pem = privateKey!.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  return crypto.subtle.importKey(
    "pkcs8",
    Buffer.from(pem, "base64"),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

/** An OAuth access token for FCM, reused until five minutes before it expires. */
async function accessToken() {
  if (cachedToken && cachedToken.expiresAt - 5 * 60_000 > Date.now()) return cachedToken.value;

  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(JSON.stringify({ iss: clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }));
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", await signingKey(), new TextEncoder().encode(`${header}.${claims}`));
  const assertion = `${header}.${claims}.${base64Url(new Uint8Array(signature))}`;

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!response.ok) throw new Error(`Google OAuth token request failed: ${response.status} ${await response.text()}`);
  const body = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
  return cachedToken.value;
}

/** A message for FCM's `messages:send` (https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages). */
export type FcmMessage = {
  token: string;
  data?: Record<string, string>;
  android?: Record<string, unknown>;
  apns?: Record<string, unknown>;
};

export class FcmError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Sends one message. Returns "unregistered" when FCM says the token is gone (app removed, token
 * replaced), so the caller can forget the device; throws on other failures so the step retries.
 */
export async function sendFcm(message: FcmMessage): Promise<"sent" | "unregistered"> {
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  if (response.ok) return "sent";

  const text = await response.text();
  // https://firebase.google.com/docs/reference/fcm/rest/v1/ErrorCode
  if (response.status === 404 || text.includes("UNREGISTERED")) return "unregistered";
  if (response.status === 400 && text.includes("registration token")) return "unregistered";
  throw new FcmError(`FCM send failed: ${response.status} ${text}`, response.status);
}
