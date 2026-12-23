import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore } from "@/lib/server/http";
import { activeCityIds, type MyShop, readMyShop, saveMyShop } from "@/lib/server/marketplace/my-shop";
import { checkShopForm, type DeliveryZone, type ShopForm } from "@/shared/marketplace";

export type MyShopResponse = { shop: MyShop | null };

/** The signed-in account's shop, or `{ shop: null }` when it runs none. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body: MyShopResponse = { shop: await readMyShop(userId) };
  return Response.json(body, { headers: noStore });
}

const str = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

function parseZones(value: unknown): DeliveryZone[] | null {
  if (!Array.isArray(value) || value.length > 100) return null;
  return value.map((zone: Record<string, unknown> | null) => ({
    cityId: str(zone?.cityId, 60),
    fee: num(zone?.fee) ?? -1,
    freeOver: num(zone?.freeOver),
    etaDays: num(zone?.etaDays),
  }));
}

/**
 * Opens the account's shop, or saves its owner's changes: `{ name, cityId, phone, whatsapp (null =
 * same as phone), instagram, bio, zones: [{ cityId, fee, freeOver, etaDays }], returnPolicyAccepted,
 * locale }`, amounts in centimes. A new or rejected shop goes to the admins' review. 400 names the
 * fields to fix; 403 for a staff member or a suspended shop.
 */
export async function PUT(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  const zones = parseZones(body?.zones);
  if (!body || !zones) return error("invalid_shop", 400);

  const form: ShopForm = {
    name: str(body.name, 200),
    cityId: str(body.cityId, 60),
    phone: str(body.phone, 30),
    whatsapp: body.whatsapp === null ? null : str(body.whatsapp, 30),
    instagram: str(body.instagram, 200),
    bio: str(body.bio, 1000),
    zones,
    returnPolicyAccepted: body.returnPolicyAccepted === true,
  };
  const { problems, clean } = checkShopForm(form, await activeCityIds());
  if (!clean) return error("invalid_shop", 400, { problems });

  const result = await saveMyShop(userId, clean, localeOf(body.locale));
  if (result.status === "staff") return error("owner_only", 403);
  if (result.status === "suspended") return error("shop_suspended", 403);
  const response: MyShopResponse = { shop: result.shop };
  return Response.json(response, { headers: noStore });
}
