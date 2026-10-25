// Server-only: import from API routes and Inngest functions, never from app screens.
import { createClerkClient, verifyToken } from "@clerk/backend";
import { isClerkAPIResponseError } from "@clerk/backend/errors";

// Sentry for every server bundle that loads this module (each API route is bundled on its own).
import "@/lib/server/sentry";

const secretKey = process.env.CLERK_SECRET_KEY;
if (!secretKey) throw new Error("CLERK_SECRET_KEY is not set");

// Optional: the instance's PEM public key (Clerk Dashboard → API keys → JWT public key). With it,
// session tokens are verified locally; without it, each cold server first fetches Clerk's JWKS.
const jwtKey = process.env.CLERK_JWT_KEY || undefined;

export const clerk = createClerkClient({ secretKey });

/** True when a Clerk Backend API call failed because the user no longer exists. */
export function isNotFound(err: unknown) {
  return isClerkAPIResponseError(err) && err.status === 404;
}

/**
 * Returns the signed-in user's id from the `Authorization: Bearer <session token>` header,
 * or null when the token is missing, expired or not signed by this Clerk instance.
 */
export async function authenticate(request: Request): Promise<string | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  try {
    const { sub } = await verifyToken(token, { secretKey, jwtKey });
    return sub;
  } catch {
    return null;
  }
}

/**
 * Like `authenticate`, plus how many minutes ago the session's first factor was verified (Clerk's
 * `fva` claim: the sign-in, or a later reverification by email code), or null when unknown.
 */
export async function authenticateWithVerification(request: Request): Promise<{ userId: string; firstFactorAgeMinutes: number | null } | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  try {
    const claims = await verifyToken(token, { secretKey, jwtKey });
    const fva = (claims as { fva?: unknown }).fva;
    const firstFactorAge = Array.isArray(fva) && typeof fva[0] === "number" ? fva[0] : null;
    return { userId: claims.sub, firstFactorAgeMinutes: firstFactorAge };
  } catch {
    return null;
  }
}

export function unauthorized() {
  return Response.json({ error: "unauthorized" }, { status: 401 });
}
