import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore } from "@/lib/server/http";
import { activeCategoryIds, createProduct, type MyProducts, readMyProducts } from "@/lib/server/marketplace/my-products";
import { checkNewProductForm, type NewProductForm } from "@/shared/marketplace";

export type MyProductsResponse = MyProducts;
export type CreateProductResponse = { slug: string };

/** The shop's listings ("My products"); 404 when the account runs no shop. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const products = await readMyProducts(userId);
  if (!products) return error("no_shop", 404);
  const body: MyProductsResponse = products;
  return Response.json(body, { headers: noStore });
}

const str = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : Number.NaN);

/**
 * Adds a product the catalog doesn't have, with the shop's offer, for an admin's review: `{ brandId
 * (or null), brandName, name, categoryId, description, ingredients (the label's list as text), benefits (one
 * per line), concerns, usage, photos
 * (ImageKit file ids), variants: [{ label, price, compareAtPrice, stock }], note, locale }`, amounts
 * in centimes. 409 `product_exists` with its slug when the brand already has that product (sell that
 * one instead). 400 names the fields to fix.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  if (!body || !Array.isArray(body.photos) || !Array.isArray(body.variants) || body.variants.length > 20 || body.photos.length > 20) {
    return error("invalid_product", 400);
  }
  const form: NewProductForm = {
    brandId: typeof body.brandId === "string" && /^[0-9a-f-]{36}$/i.test(body.brandId) ? body.brandId : null,
    brandName: str(body.brandName, 100),
    name: str(body.name, 200),
    categoryId: str(body.categoryId, 60),
    description: str(body.description, 3000),
    ingredients: str(body.ingredients, 8000),
    // Left out by app versions from before the AI Product Studio.
    benefits: str(body.benefits, 2000),
    concerns: Array.isArray(body.concerns) ? body.concerns.slice(0, 20).map((concern: unknown) => str(concern, 40)) : [],
    usage: str(body.usage, 1500),
    photos: body.photos.map((photo: unknown) => str(photo, 60)),
    variants: body.variants.map((variant: Record<string, unknown> | null) => ({
      label: str(variant?.label, 60),
      price: num(variant?.price),
      compareAtPrice: variant?.compareAtPrice === null ? null : num(variant?.compareAtPrice),
      stock: num(variant?.stock),
    })),
    note: str(body.note, 400),
  };
  const { problems, clean } = checkNewProductForm(form, await activeCategoryIds());
  if (!clean) return error("invalid_product", 400, { problems });

  const result = await createProduct(userId, clean, localeOf(body.locale));
  switch (result.status) {
    case "created": {
      const response: CreateProductResponse = { slug: result.slug };
      return Response.json(response, { status: 201, headers: noStore });
    }
    case "exists":
      return error("product_exists", 409, { slug: result.slug });
    case "no_shop":
      return error("no_shop", 404);
    case "suspended":
      return error("shop_suspended", 403);
    default:
      return error("invalid_product", 400, { problems: { [result.status]: "invalid" } });
  }
}
