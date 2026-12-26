import { inngest, ordersPlaced } from "@/inngest/client";
import { authenticate } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { type CheckoutResult, placeCheckout } from "@/lib/server/marketplace/checkout";
import { guestIdOf, missingGuest, RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";
import { normalizeMoroccanPhone, parseCartLines } from "@/shared/marketplace";

export type CheckoutResponse = CheckoutResult;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CITY = /^[a-z0-9][a-z0-9-]{0,59}$/;
const LOCALES = ["en", "fr", "ar"];

const text = (value: unknown, min: number, max: number) => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
};

/**
 * Places the cart: `{ requestId, lines, total?, city, contact: { name, phone }, address, note?, locale }`.
 * Open to guests (identified by the device's guest id) and to signed-in buyers. Retrying the same
 * requestId returns the same orders. 409 with the cart priced again when it can't be ordered as it
 * is (a line sold out, a shop no longer delivering, a total above the `total` the buyer was shown), and 409 without orders when too many already
 * wait for a shop's call or an admin blocked the number.
 */
export async function POST(request: Request) {
  return withRateLimit(request, RATE_LIMITS.checkout, async () => {
    const userId = await authenticate(request);
    const guestId = userId ? null : guestIdOf(request);
    if (!userId && !guestId) return missingGuest();

    const body = await jsonBody(request);
    const contact = body?.contact as Record<string, unknown> | undefined;
    const lines = parseCartLines(body?.lines);
    const requestId = typeof body?.requestId === "string" && UUID.test(body.requestId) ? body.requestId.toLowerCase() : null;
    const cityId = typeof body?.city === "string" && CITY.test(body.city) ? body.city : null;
    const contactName = text(contact?.name, 2, 80);
    const phone = typeof contact?.phone === "string" ? normalizeMoroccanPhone(contact.phone) : null;
    const address = text(body?.address, 5, 300);
    const note = body?.note === undefined || body?.note === null || body?.note === "" ? null : text(body.note, 1, 300);
    const expectedTotal = Number.isSafeInteger(body?.total) ? (body!.total as number) : null;
    const locale = typeof body?.locale === "string" && LOCALES.includes(body.locale) ? body.locale : "en";
    if (!lines || lines.length === 0 || !requestId || !cityId) return error("invalid_checkout", 400);
    if (!contactName) return error("invalid_name", 400);
    if (!phone) return error("invalid_phone", 400);
    if (!address) return error("invalid_address", 400);
    if (body?.note && !note) return error("invalid_note", 400);

    const result: CheckoutResponse = await placeCheckout(
      { requestId, lines, expectedTotal, cityId, contactName, phone, address, note, locale },
      userId ? { userId } : { guestId: guestId! },
    );
    if (result.status === "placed") {
      // The shops hear about their new orders (once per checkout, even if this tap is retried).
      try {
        await inngest.send(ordersPlaced.create({ numbers: result.orders.map((order) => order.number) }, { id: `orders-${result.checkoutId}` }));
      } catch (err) {
        console.error("Sending new order notifications failed:", err instanceof Error ? err.message : err);
      }
    }
    const status = result.status === "placed" ? 201 : 409;
    return Response.json(result, { status, headers: noStore });
  });
}
