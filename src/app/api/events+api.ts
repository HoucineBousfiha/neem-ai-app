import { authenticate, unauthorized } from "@/lib/server/clerk";
import { CLIENT_EVENTS, type EventName, trackEvent } from "@/lib/server/events";

// A prop the app sends is a short label (a screen, a step), never free text.
const MAX_PROP_LENGTH = 40;

/** The app's funnel events (e.g. the paywall shown): only names and props in CLIENT_EVENTS. */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = (await request.json().catch(() => null)) as { name?: unknown; props?: unknown } | null;
  const name = body?.name as EventName;
  const allowed = typeof name === "string" ? CLIENT_EVENTS[name] : undefined;
  if (!allowed) return Response.json({ error: "unknown_event" }, { status: 400 });

  const sent = body?.props && typeof body.props === "object" ? (body.props as Record<string, unknown>) : {};
  const props = Object.fromEntries(
    allowed.flatMap((key) => {
      const value = sent[key];
      return typeof value === "string" && value.length <= MAX_PROP_LENGTH ? [[key, value]] : [];
    }),
  );
  await trackEvent(userId, name, props);
  return new Response(null, { status: 204 });
}
