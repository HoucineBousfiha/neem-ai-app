import { inngest, revenueCatEventReceived } from "@/inngest/client";

type WebhookEvent = {
  id?: string;
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  transferred_from?: string[];
  transferred_to?: string[];
  product_id?: string;
  store?: string;
  environment?: string;
  purchased_at_ms?: number;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number;
  period_type?: string;
  transaction_id?: string;
  price_in_purchased_currency?: number | null;
  currency?: string | null;
  cancel_reason?: string;
  expiration_reason?: string;
  new_product_id?: string;
  grace_period_expiration_at_ms?: number | null;
};

/** Constant-time comparison of the Authorization header with the shared secret. */
async function sameSecret(received: string, expected: string) {
  const hash = async (value: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  const [a, b] = await Promise.all([hash(received), hash(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Public route: RevenueCat deliveries carry no session, the Authorization header is the only check.
export async function POST(request: Request) {
  const secret = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!secret) {
    console.error("REVENUECAT_WEBHOOK_AUTH is not set");
    return new Response("Not configured", { status: 500 });
  }
  // The dashboard's "Authorization header value" is sent as is; accept it with or without "Bearer ".
  const header = request.headers.get("authorization") ?? "";
  if (!(await sameSecret(header, secret)) && !(await sameSecret(header, `Bearer ${secret}`))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { event?: WebhookEvent } | null;
  const event = body?.event;
  if (!event?.id || !event.type) return new Response("Bad request", { status: 400 });

  const appUserIds = [
    ...new Set(
      [
        event.app_user_id,
        event.original_app_user_id,
        ...(event.aliases ?? []),
        ...(event.transferred_from ?? []),
        ...(event.transferred_to ?? []),
      ].filter((id): id is string => !!id && !id.startsWith("$RCAnonymousID:")),
    ),
  ];

  // Only anonymous ids (a purchase before sign-in can't happen in Neem): nothing to mirror.
  if (appUserIds.length === 0) return new Response("OK", { status: 200 });

  // Answer fast (RevenueCat waits 60 s at most) and let Inngest do the work; the event id dedupes retries.
  await inngest.send(
    revenueCatEventReceived.create(
      {
        type: event.type,
        appUserIds,
        productId: event.product_id ?? null,
        store: event.store ?? null,
        environment: event.environment ?? null,
        purchasedAtMs: event.purchased_at_ms ?? null,
        expirationAtMs: event.expiration_at_ms ?? null,
        // For the billing email (receipt, cancellation, billing issue).
        eventAtMs: event.event_timestamp_ms ?? null,
        periodType: event.period_type ?? null,
        transactionId: event.transaction_id ?? null,
        price: event.price_in_purchased_currency ?? null,
        currency: event.currency ?? null,
        endReason: event.cancel_reason ?? event.expiration_reason ?? null,
        newProductId: event.new_product_id ?? null,
        gracePeriodEndsAtMs: event.grace_period_expiration_at_ms ?? null,
      },
      { id: `revenuecat-${event.id}` },
    ),
  );
  return new Response("OK", { status: 200 });
}
