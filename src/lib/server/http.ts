// Server-only: small helpers shared by the simulation flow's API routes.
import { failureText } from "@/lib/server/failure-text";
import { ProviderError } from "@/lib/server/openai";
import { isLocale, type Locale } from "@/lib/server/simulation-prompts";

/** The request body as an object, or null when it isn't JSON. */
export async function jsonBody(request: Request) {
  const body = (await request.json().catch(() => null)) as unknown;
  return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

/** The app's language for AI-written text; English when missing or unknown. */
export const localeOf = (value: unknown): Locale => (isLocale(value) ? value : "en");

export const error = (code: string, status: number, extra?: Record<string, unknown>) =>
  Response.json({ error: code, ...extra }, { status });

/**
 * A model call failed during a request: tell the app whether trying again may help. Logged without
 * the request content (it may hold the user's description).
 */
export function providerFailure(err: unknown, area: string) {
  if (err instanceof ProviderError) {
    console.error(`${area}: ${err.message}`);
    if (err.code === "refused") return error("ai_refused", 422);
    if (err.code === "not_configured") return error("ai_not_configured", 503);
    return error("ai_unavailable", 503, { retryable: err.retryable });
  }
  console.error(`${area} failed: ${failureText(err)}`);
  return error("server_error", 500);
}

/** A paid AI feature switched off in app_config: the app shows its calm "paused" message. */
export const aiPaused = () => error("ai_paused", 503);

/** A reading usage-limits.ts stopped: paused, or too many in 24 hours (the app says when to try again). */
export const readBlocked = (code: "read_limit" | "ai_paused", nextAt: string | null) =>
  code === "ai_paused" ? aiPaused() : error("read_limit", 429, { nextAt });

/**
 * Public catalog pages: many buyers opening the same one share an answer for a moment. Short, because
 * a change must show on every device within seconds; screens told of one ask past it (`fresh`).
 */
export const publicBriefly = { "Cache-Control": "public, max-age=10" };

export const noStore = { "Cache-Control": "no-store" };
