// Server-only: import from API routes and Inngest functions, never from app screens.
import { createClerkClient, verifyToken } from "@clerk/backend";
import { isClerkAPIResponseError } from "@clerk/backend/errors";

const secretKey = process.env.CLERK_SECRET_KEY;
if (!secretKey) throw new Error("CLERK_SECRET_KEY is not set");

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
    const { sub } = await verifyToken(token, { secretKey });
    return sub;
  } catch {
    return null;
  }
}

export function unauthorized() {
  return Response.json({ error: "unauthorized" }, { status: 401 });
}
