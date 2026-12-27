/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { addToCart, MAX_CART_LINES, MAX_QUANTITY_PER_LINE, mergeCarts, parseCartLines, type PricedLine, setQuantity, splitCart } from "./cart.ts";
import { checkCatalogEdit } from "./catalog-edit.ts";
import { checkCorrectionForm, type CorrectionForm } from "./corrections.ts";
import { quoteDelivery } from "./delivery.ts";
import { checkDecline, hoursToConfirm, isShopMove, shopActions, tabOfStatus, TAB_STATUSES } from "./seller-orders.ts";
import {
  checkNewProductForm,
  checkOfferForm,
  listingState,
  unfoundListing,
  madText,
  type NewProductForm,
  parseInci,
  parseMadText,
  parseStockText,
  parseVariantSize,
  proposedSimulation,
  tidyVariantLabel,
} from "./listing.ts";
import { pickLocalized } from "./localized.ts";
import { INVITE_DAYS, inviteLink, inviteState, inviteTokenIn, isInviteToken, memberName } from "./team.ts";
import { canReview, checkReview, formatRating, REVIEW_TEXT_MAX, reviewerName, starsOf } from "./reviews.ts";
import { formatMad, fromMad, isCentimes } from "./money.ts";
import { buyerCanCancel, buyerUpdateOf, checkMove, confirmationExpired, holdsReservation, nextStatuses, ORDER_STATUSES, shopUpdateOf } from "./order-status.ts";
import { formatMoroccanPhone, normalizeMoroccanPhone, whatsappUrl } from "./phone.ts";
import { checkVerification, cleanDocumentNumber, documentNumberOk } from "./verification.ts";
import { canMoveReturn, canOpenDispute, canRequestReturn, checkReturnNote, checkReturnRequest, refundOwed, returnOpen, wholeOrderReturned } from "./returns.ts";
import { checkShopForm, normalizeInstagram, type ShopForm, statusAfterSave } from "./shop-form.ts";
import { slugify, slugWithSuffix } from "./slug.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe("money", () => {
  it("converts dirhams to whole centimes", () => {
    assert.equal(fromMad(149), 14900);
    assert.equal(fromMad(149.5), 14950);
    assert.equal(fromMad(0.1 + 0.2), 30);
    assert.throws(() => fromMad(-1));
    assert.equal(isCentimes(14900), true);
    assert.equal(isCentimes(149.5), false);
  });

  it("formats prices per language", () => {
    assert.equal(formatMad(14900), "149,00\u00A0MAD");
    assert.equal(formatMad(14950), "149,50\u00A0MAD");
    assert.equal(formatMad(14950, "fr"), "149,50\u00A0MAD");
    assert.equal(formatMad(14900, "ar"), "149,00\u00A0درهم");
    assert.equal(formatMad(125000), "1\u00A0250,00\u00A0MAD");
    assert.equal(formatMad(123456789), "1\u00A0234\u00A0567,89\u00A0MAD");
    assert.equal(formatMad(5), "0,05\u00A0MAD");
  });
});

describe("delivery", () => {
  const zones = [
    { cityId: "casablanca", fee: 2000, freeOver: 30000, etaDays: 1 },
    { cityId: "rabat", fee: 3500, freeOver: null, etaDays: 2 },
  ];

  it("charges the city's fee", () => {
    assert.deepEqual(quoteDelivery(zones, "rabat", 50000), { delivers: true, fee: 3500, free: false, etaDays: 2 });
  });

  it("is free from the shop's threshold", () => {
    assert.deepEqual(quoteDelivery(zones, "casablanca", 30000), { delivers: true, fee: 0, free: true, etaDays: 1 });
    assert.equal((quoteDelivery(zones, "casablanca", 29999) as { fee: number }).fee, 2000);
  });

  it("knows when the shop doesn't deliver to a city", () => {
    assert.deepEqual(quoteDelivery(zones, "agadir", 10000), { delivers: false });
  });
});

describe("cart", () => {
  it("adds, raises, caps and removes lines", () => {
    let cart = addToCart([], "a");
    cart = addToCart(cart, "b", 2);
    cart = addToCart(cart, "a", 3);
    assert.deepEqual(cart, [
      { offerVariantId: "a", quantity: 4 },
      { offerVariantId: "b", quantity: 2 },
    ]);
    assert.equal(addToCart(cart, "a", 50)[0].quantity, MAX_QUANTITY_PER_LINE);
    assert.deepEqual(setQuantity(cart, "a", 0), [{ offerVariantId: "b", quantity: 2 }]);
  });

  it("merges a guest cart into the account's at sign-in", () => {
    const merged = mergeCarts(
      [{ offerVariantId: "a", quantity: 1 }],
      [
        { offerVariantId: "b", quantity: 1 },
        { offerVariantId: "a", quantity: 2 },
      ],
    );
    assert.deepEqual(merged, [
      { offerVariantId: "a", quantity: 3 },
      { offerVariantId: "b", quantity: 1 },
    ]);
  });

  it("reads the lines a cart request sent, and refuses anything else", () => {
    const a = "48D7A035-725E-44A6-ACDF-B496182AB68E";
    const b = "8ee359bd-9bac-446e-a26c-38a04e2e36c0";
    assert.deepEqual(parseCartLines([{ offerVariantId: a, quantity: 2 }, { offerVariantId: b, quantity: 1 }]), [
      { offerVariantId: a.toLowerCase(), quantity: 2 },
      { offerVariantId: b, quantity: 1 },
    ]);
    assert.deepEqual(parseCartLines([]), []);
    assert.equal(parseCartLines(null), null);
    assert.equal(parseCartLines([{ offerVariantId: "nope", quantity: 1 }]), null);
    assert.equal(parseCartLines([{ offerVariantId: b, quantity: 0 }]), null);
    assert.equal(parseCartLines([{ offerVariantId: b, quantity: MAX_QUANTITY_PER_LINE + 1 }]), null);
    assert.equal(parseCartLines([{ offerVariantId: b, quantity: 1.5 }]), null);
    // The same line twice, even in another case, is not a cart.
    assert.equal(parseCartLines([{ offerVariantId: a, quantity: 1 }, { offerVariantId: a.toLowerCase(), quantity: 1 }]), null);
    const many = Array.from({ length: MAX_CART_LINES + 1 }, (_, index) => ({
      offerVariantId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      quantity: 1,
    }));
    assert.equal(parseCartLines(many), null);
    assert.equal(parseCartLines(many.slice(1))?.length, MAX_CART_LINES);
  });

  const line = (offerVariantId: string, shopId: string, quantity: number, unitPrice: number, extra: Partial<PricedLine> = {}): PricedLine => ({
    offerVariantId,
    shopId,
    quantity,
    unitPrice,
    available: 20,
    purchasable: true,
    ...extra,
  });
  const deliveries = [
    { shopId: "skinlab", zones: [{ cityId: "casa", fee: 2000, freeOver: 30000, etaDays: 1 }] },
    { shopId: "derma", zones: [{ cityId: "casa", fee: 3000, freeOver: null, etaDays: 2 }] },
  ];

  it("splits one checkout into one order per shop, each with its delivery fee", () => {
    const split = splitCart([line("a", "skinlab", 2, 14900), line("b", "derma", 1, 18900), line("c", "skinlab", 1, 5000)], deliveries, "casa");
    assert.equal(split.orderable, true);
    assert.deepEqual(
      split.orders.map((order) => [order.shopId, order.subtotal, order.deliveryFee, order.total]),
      [
        ["skinlab", 34800, 0, 34800],
        ["derma", 18900, 3000, 21900],
      ],
    );
    assert.equal(split.grandTotal, 56700);
  });

  it("reports stock, availability and delivery problems", () => {
    const split = splitCart(
      [
        line("a", "skinlab", 3, 100, { available: 2 }),
        line("b", "skinlab", 1, 100, { available: 0 }),
        line("c", "derma", 1, 100, { purchasable: false }),
        line("d", "derma", 0, 100),
      ],
      deliveries,
      "casa",
    );
    assert.equal(split.orderable, false);
    assert.deepEqual(split.lineProblems, [
      { offerVariantId: "a", problem: "not_enough_stock", available: 2 },
      { offerVariantId: "b", problem: "out_of_stock" },
      { offerVariantId: "c", problem: "unavailable" },
      { offerVariantId: "d", problem: "invalid_quantity" },
    ]);
    assert.deepEqual(splitCart([line("a", "skinlab", 1, 100)], deliveries, "fes").shopProblems, [
      { shopId: "skinlab", problem: "no_delivery_to_city" },
    ]);
  });

  it("has nothing to order when empty", () => {
    assert.equal(splitCart([], deliveries, "casa").orderable, false);
  });
});

describe("order status", () => {
  it("lets the shop confirm, ship and deliver", () => {
    assert.deepEqual(checkMove("placed", "confirmed", "shop"), { allowed: true, stock: "none" });
    assert.deepEqual(checkMove("confirmed", "shipped", "shop"), { allowed: true, stock: "none" });
    assert.deepEqual(checkMove("shipped", "delivered", "shop"), { allowed: true, stock: "deduct" });
  });

  it("releases stock when an order is rejected, cancelled or refused at the door", () => {
    assert.deepEqual(checkMove("placed", "rejected", "shop"), { allowed: true, stock: "release" });
    assert.deepEqual(checkMove("confirmed", "cancelled", "buyer"), { allowed: true, stock: "release" });
    assert.deepEqual(checkMove("placed", "cancelled", "system"), { allowed: true, stock: "release" });
    assert.deepEqual(checkMove("shipped", "returned", "shop"), { allowed: true, stock: "release" });
    assert.deepEqual(checkMove("delivered", "returned", "admin"), { allowed: true, stock: "restock" });
  });

  it("refuses moves that skip steps or come from the wrong side", () => {
    assert.deepEqual(checkMove("placed", "delivered", "shop"), { allowed: false, reason: "not_allowed" });
    assert.deepEqual(checkMove("shipped", "cancelled", "buyer"), { allowed: false, reason: "not_allowed" });
    assert.deepEqual(checkMove("placed", "confirmed", "buyer"), { allowed: false, reason: "wrong_actor" });
    assert.deepEqual(checkMove("cancelled", "cancelled", "admin"), { allowed: false, reason: "same_status" });
  });

  it("knows what each side can do next", () => {
    assert.deepEqual(nextStatuses("placed", "shop"), ["confirmed", "rejected"]);
    assert.deepEqual(nextStatuses("placed", "buyer"), ["cancelled"]);
    assert.deepEqual(nextStatuses("delivered", "buyer"), []);
    assert.equal(buyerCanCancel("shipped"), false);
    assert.equal(holdsReservation("shipped"), true);
    assert.equal(holdsReservation("delivered"), false);
  });

  it("expires unconfirmed orders after 48 hours", () => {
    const placedAt = new Date("2026-12-20T10:00:00Z");
    assert.equal(confirmationExpired("placed", placedAt, new Date(placedAt.getTime() + 47 * HOUR)), false);
    assert.equal(confirmationExpired("placed", placedAt, new Date(placedAt.getTime() + 48 * HOUR)), true);
    assert.equal(confirmationExpired("confirmed", placedAt, new Date(placedAt.getTime() + 72 * HOUR)), false);
  });
});

describe("returns", () => {
  const deliveredAt = new Date("2026-12-01T12:00:00Z");

  it("accepts return requests for 7 days after delivery", () => {
    assert.equal(canRequestReturn(deliveredAt, new Date(deliveredAt.getTime() + 6 * DAY)), true);
    assert.equal(canRequestReturn(deliveredAt, new Date(deliveredAt.getTime() + 7 * DAY)), false);
    assert.equal(canRequestReturn(null, deliveredAt), false);
  });

  it("opens a dispute after a refusal or 3 days of silence", () => {
    assert.equal(canOpenDispute("refused", deliveredAt, deliveredAt), true);
    assert.equal(canOpenDispute("requested", deliveredAt, new Date(deliveredAt.getTime() + 2 * DAY)), false);
    assert.equal(canOpenDispute("requested", deliveredAt, new Date(deliveredAt.getTime() + 3 * DAY)), true);
    assert.equal(canOpenDispute("accepted", deliveredAt, new Date(deliveredAt.getTime() + 9 * DAY)), false);
    assert.equal(refundOwed("resolved_buyer"), true);
    assert.equal(refundOwed("resolved_shop"), false);
  });

  const lines = [
    { id: "a", quantity: 2 },
    { id: "b", quantity: 1 },
  ];

  it("checks a return request against the order's lines", () => {
    const ok = checkReturnRequest({ items: [{ orderItemId: "a", quantity: 1 }], reason: "damaged", details: "  Cap broken  " }, lines);
    assert.deepEqual(ok, { ok: true, request: { items: [{ orderItemId: "a", quantity: 1 }], reason: "damaged", details: "Cap broken" } });
    assert.deepEqual(checkReturnRequest({ items: [], reason: "damaged" }, lines), { ok: false, problem: "items" });
    assert.deepEqual(checkReturnRequest({ items: [{ orderItemId: "a", quantity: 3 }], reason: "damaged" }, lines), { ok: false, problem: "items" });
    assert.deepEqual(checkReturnRequest({ items: [{ orderItemId: "z", quantity: 1 }], reason: "damaged" }, lines), { ok: false, problem: "items" });
    assert.deepEqual(
      checkReturnRequest({ items: [{ orderItemId: "a", quantity: 1 }, { orderItemId: "a", quantity: 1 }], reason: "damaged" }, lines),
      { ok: false, problem: "items" },
    );
    assert.deepEqual(checkReturnRequest({ items: [{ orderItemId: "b", quantity: 1 }], reason: "broken" }, lines), { ok: false, problem: "reason" });
    assert.deepEqual(checkReturnRequest({ items: [{ orderItemId: "b", quantity: 1 }], reason: "other", details: "no" }, lines), { ok: false, problem: "details" });
    assert.equal(checkReturnRequest({ items: [{ orderItemId: "b", quantity: 1 }], reason: "changed_mind" }, lines).ok, true);
  });

  it("checks notes", () => {
    assert.deepEqual(checkReturnNote("  Opened   jar ", true), { ok: true, note: "Opened jar" });
    assert.deepEqual(checkReturnNote("", true), { ok: false });
    assert.deepEqual(checkReturnNote(undefined, false), { ok: true, note: null });
    assert.deepEqual(checkReturnNote("x".repeat(301), false), { ok: false });
  });

  it("moves a return only by its actor", () => {
    assert.equal(canMoveReturn("requested", "accepted", "shop"), true);
    assert.equal(canMoveReturn("requested", "accepted", "buyer"), false);
    assert.equal(canMoveReturn("refused", "disputed", "buyer"), true);
    assert.equal(canMoveReturn("accepted", "disputed", "buyer"), false);
    assert.equal(canMoveReturn("disputed", "resolved_buyer", "admin"), true);
    assert.equal(canMoveReturn("disputed", "resolved_buyer", "shop"), false);
    assert.equal(canMoveReturn("resolved_buyer", "refunded", "shop"), true);
    assert.equal(canMoveReturn("resolved_shop", "refunded", "shop"), false);
    assert.equal(returnOpen("disputed"), true);
    assert.equal(returnOpen("refused"), false);
  });

  it("knows when the whole order came back", () => {
    assert.equal(wholeOrderReturned(lines, [{ orderItemId: "a", quantity: 2 }, { orderItemId: "b", quantity: 1 }]), true);
    assert.equal(wholeOrderReturned(lines, [{ orderItemId: "a", quantity: 1 }, { orderItemId: "b", quantity: 1 }]), false);
  });
});

describe("verification", () => {
  it("checks document numbers", () => {
    assert.equal(documentNumberOk("ice", "001 234 567 000 089"), true);
    assert.equal(documentNumberOk("ice", "00123456700008"), false);
    assert.equal(documentNumberOk("rc", "rc-12345"), true);
    assert.equal(documentNumberOk("auto_entrepreneur", ""), false);
    assert.equal(cleanDocumentNumber(" ab-12.3 "), "AB123");
  });

  it("checks a badge request", () => {
    const ok = checkVerification({ document: "ice", number: "001234567000089", documentFileId: "file_abc1", idFileId: "file_def2" });
    assert.deepEqual(ok, { ok: true, input: { document: "ice", number: "001234567000089", documentFileId: "file_abc1", idFileId: "file_def2" } });
    assert.deepEqual(checkVerification({ document: "passport" }), { ok: false, problem: "document" });
    assert.deepEqual(checkVerification({ document: "rc", number: "12" }), { ok: false, problem: "document_photo" });
    assert.deepEqual(checkVerification({ document: "rc", number: "12", documentFileId: "file_abc1" }), { ok: false, problem: "id_photo" });
    assert.deepEqual(checkVerification({ document: "ice", number: "12", documentFileId: "a", idFileId: "b" }), { ok: false, problem: "number" });
  });
});

describe("phone", () => {
  it("normalizes the ways Moroccan numbers are typed", () => {
    for (const input of ["06 12 34 56 78", "0612345678", "+212 6 12 34 56 78", "00212612345678", "212612345678", "06-12-34-56-78"]) {
      assert.equal(normalizeMoroccanPhone(input), "+212612345678", input);
    }
    assert.equal(normalizeMoroccanPhone("0522123456"), "+212522123456");
    assert.equal(normalizeMoroccanPhone("0812345678"), null);
    assert.equal(normalizeMoroccanPhone("061234567"), null);
    assert.equal(normalizeMoroccanPhone("+33612345678"), null);
  });

  it("formats and links numbers", () => {
    assert.equal(formatMoroccanPhone("+212612345678"), "06 12 34 56 78");
    assert.equal(whatsappUrl("+212612345678", "Bonjour"), "https://wa.me/212612345678?text=Bonjour");
  });
});

describe("localized text and slugs", () => {
  it("falls back to the closest language", () => {
    assert.equal(pickLocalized({ fr: "Sérums", ar: "أمصال" }, "en"), "Sérums");
    assert.equal(pickLocalized({ en: "Serums", fr: "Sérums" }, "ar"), "Sérums");
    assert.equal(pickLocalized({ en: "  " }, "en"), "");
    assert.equal(pickLocalized(null, "fr"), "");
  });

  it("makes URL slugs", () => {
    assert.equal(slugify("La Roche-Posay Anthelios UVMune 400 SPF50+"), "la-roche-posay-anthelios-uvmune-400-spf50");
    assert.equal(slugify("Crème Hydratante & Apaisante"), "creme-hydratante-and-apaisante");
    assert.equal(slugify("صيدلية النور"), "");
    assert.equal(slugWithSuffix("", "a1b2c3"), "a1b2c3");
    assert.equal(slugWithSuffix("skinlab", "a1b2"), "skinlab-a1b2");
  });
});

describe("shop form", () => {
  const cities = new Set(["casablanca", "rabat"]);
  const form: ShopForm = {
    name: "  SkinLab   Beauty ",
    cityId: "casablanca",
    phone: "06 12 34 56 78",
    whatsapp: null,
    instagram: "https://www.instagram.com/SkinLab.ma/",
    bio: "",
    zones: [
      { cityId: "casablanca", fee: 2_000, freeOver: 30_000, etaDays: 2 },
      { cityId: "rabat", fee: 3_500, freeOver: null, etaDays: null },
    ],
    returnPolicyAccepted: true,
  };

  it("cleans a valid shop", () => {
    const { problems, clean } = checkShopForm(form, cities);
    assert.deepEqual(problems, {});
    assert.equal(clean?.name, "SkinLab Beauty");
    assert.equal(clean?.phone, "+212612345678");
    assert.equal(clean?.whatsapp, "+212612345678");
    assert.equal(clean?.instagram, "skinlab.ma");
  });

  it("names every field to fix", () => {
    const { problems, clean } = checkShopForm(
      { ...form, name: "A", cityId: "paris", phone: "123", whatsapp: "999", instagram: "not a handle!", zones: [], returnPolicyAccepted: false },
      cities,
    );
    assert.equal(clean, null);
    assert.deepEqual(Object.keys(problems).sort(), ["city", "instagram", "name", "phone", "returnPolicy", "whatsapp", "zones"]);
  });

  it("refuses repeated cities and odd fees", () => {
    const twice = { cityId: "rabat", fee: 1_000, freeOver: null, etaDays: null };
    assert.equal(checkShopForm({ ...form, zones: [twice, twice] }, cities).problems.zones, "city");
    assert.equal(checkShopForm({ ...form, zones: [{ ...twice, fee: 60_000 }] }, cities).problems.zones, "fee");
    assert.equal(checkShopForm({ ...form, zones: [{ ...twice, etaDays: 30 }] }, cities).problems.zones, "fee");
    assert.equal(checkShopForm({ ...form, zones: [{ ...twice, fee: 0 }] }, cities).clean?.zones[0]?.fee, 0);
  });

  it("reads Instagram handles", () => {
    assert.equal(normalizeInstagram("@neem.skin"), "neem.skin");
    assert.equal(normalizeInstagram(" "), null);
    assert.equal(normalizeInstagram("two words"), undefined);
  });

  it("sends new and rejected shops to review, keeps approval", () => {
    assert.equal(statusAfterSave(null), "pending");
    assert.equal(statusAfterSave("rejected"), "pending");
    assert.equal(statusAfterSave("approved"), "approved");
    assert.equal(statusAfterSave("pending"), "pending");
    assert.equal(statusAfterSave("suspended"), null);
  });
});

describe("seller listing", () => {
  it("reads prices and stock the way sellers type them", () => {
    assert.equal(parseMadText("149"), 14900);
    assert.equal(parseMadText("149,5"), 14950);
    assert.equal(parseMadText("1 250.50"), 125050);
    assert.equal(parseMadText(""), null);
    assert.ok(Number.isNaN(parseMadText("12a")));
    assert.equal(madText(14950), "149,5");
    assert.equal(madText(null), "");
    assert.equal(parseStockText(""), 0);
    assert.equal(parseStockText("12"), 12);
    assert.ok(Number.isNaN(parseStockText("-1")));
  });

  it("keeps only the sizes a shop sells and checks their prices", () => {
    const ids = new Set(["a", "b"]);
    const ok = checkOfferForm(
      {
        status: "live",
        note: "  Pharmacy stock ",
        variants: [
          { variantId: "a", sold: true, price: 14900, compareAtPrice: 19900, stock: 3 },
          { variantId: "b", sold: false, price: Number.NaN, compareAtPrice: null, stock: 0 },
        ],
      },
      ids,
    );
    assert.deepEqual(ok.clean, { status: "live", note: "Pharmacy stock", variants: [{ variantId: "a", price: 14900, compareAtPrice: 19900, stock: 3 }] });

    const none = checkOfferForm({ status: "live", note: "", variants: [{ variantId: "a", sold: false, price: 1, compareAtPrice: null, stock: 0 }] }, ids);
    assert.equal(none.problems.none, "missing");

    const bad = checkOfferForm(
      {
        status: "paused",
        note: "",
        variants: [
          { variantId: "a", sold: true, price: 0, compareAtPrice: null, stock: 1 },
          { variantId: "b", sold: true, price: 10000, compareAtPrice: 9000, stock: 1 },
        ],
      },
      ids,
    );
    assert.equal(bad.problems["variant:a"], "price");
    assert.equal(bad.problems["variant:b"], "compare");
    assert.equal(bad.clean, null);

    const unknown = checkOfferForm({ status: "live", note: "", variants: [{ variantId: "zzz", sold: true, price: 100, compareAtPrice: null, stock: 1 }] }, ids);
    assert.equal(unknown.problems.none, "missing");
  });

  const product: NewProductForm = {
    brandId: null,
    brandName: "  Atlas  Skin ",
    name: "Argan Night Cream",
    categoryId: "moisturisers",
    description: "",
    ingredients: "Aqua, Argania Spinosa Kernel Oil ; Glycerin.",
    benefits: "• Nourishes\n\n- Softens  skin",
    concerns: ["dryness", "made_up"],
    usage: " At night. ",
    photos: ["file1"],
    variants: [{ label: "50ML", price: 18000, compareAtPrice: null, stock: 4 }],
    note: "",
  };

  it("checks a new product and tidies what the seller typed", () => {
    const { clean, problems } = checkNewProductForm(product, new Set(["moisturisers"]));
    assert.deepEqual(problems, {});
    assert.equal(clean?.brandName, "Atlas Skin");
    assert.deepEqual(clean?.ingredients, ["Aqua", "Argania Spinosa Kernel Oil", "Glycerin"]);
    assert.equal(clean?.variants[0]?.label, "50 ml");
    assert.deepEqual(clean?.benefits, ["Nourishes", "Softens skin"]);
    assert.deepEqual(clean?.concerns, ["dryness"]);
    assert.equal(clean?.usage, "At night.");

    const bad = checkNewProductForm(
      { ...product, brandName: "", categoryId: "nope", photos: [], variants: [{ label: "30 ml", price: 100, compareAtPrice: null, stock: 1 }, { label: "30ML", price: 100, compareAtPrice: null, stock: 1 }] },
      new Set(["moisturisers"]),
    );
    assert.equal(bad.problems.brand, "missing");
    assert.equal(bad.problems.category, "missing");
    assert.equal(bad.problems.photos, "missing");
    assert.equal(bad.problems["variant:1"], "duplicate");
    // A brand picked from the catalog needs no typed name.
    assert.equal(checkNewProductForm({ ...product, brandId: "x", brandName: "" }, new Set(["moisturisers"])).problems.brand, undefined);
  });

  it("reads sizes, ingredients and the first simulation guess", () => {
    assert.equal(tidyVariantLabel(" 30ML "), "30 ml");
    assert.equal(tidyVariantLabel("1,5 L"), "1.5 l");
    assert.deepEqual(parseVariantSize("30 ml"), { value: 30, unit: "ml" });
    assert.deepEqual(parseVariantSize("Travel size"), { value: null, unit: null });
    assert.deepEqual(parseInci("Aqua,, Glycerin\nNiacinamide."), ["Aqua", "Glycerin", "Niacinamide"]);
    assert.equal(proposedSimulation("serums"), "proposed_yes");
    assert.equal(proposedSimulation("tools"), "proposed_no");
  });

  it("tells a seller about their own product that buyers can't find", () => {
    const mine = [
      { name: "Glow Serum", brand: "Atlas", state: "live" as const },
      { name: "Crème Éclat", brand: "Atlas", state: "in_review" as const },
    ];
    assert.equal(unfoundListing(mine, "creme  atlas"), mine[1]);
    assert.equal(unfoundListing(mine, "glow serum"), null);
    assert.equal(unfoundListing(mine, "c"), null);
    assert.equal(unfoundListing(mine, "  "), null);
  });

  it("names a listing's state, the most pressing first", () => {
    const base = { productStatus: "published", offerStatus: "live", shopApproved: true, available: 2 } as const;
    assert.equal(listingState(base), "live");
    assert.equal(listingState({ ...base, available: 0 }), "sold_out");
    assert.equal(listingState({ ...base, offerStatus: "paused" }), "paused");
    assert.equal(listingState({ ...base, shopApproved: false }), "shop_pending");
    assert.equal(listingState({ ...base, productStatus: "pending_review" }), "in_review");
    assert.equal(listingState({ ...base, productStatus: "rejected", offerStatus: "hidden" }), "rejected");
    assert.equal(listingState({ ...base, offerStatus: "hidden" }), "hidden");
  });
});

describe("reviews", () => {
  const day = 24 * 60 * 60 * 1000;
  const now = new Date("2026-12-24T12:00:00Z");

  it("opens for delivered orders, for 90 days", () => {
    assert.equal(canReview("delivered", new Date(now.getTime() - 10 * day), now), true);
    assert.equal(canReview("delivered", new Date(now.getTime() - 91 * day), now), false);
    assert.equal(canReview("shipped", null, now), false);
    assert.equal(canReview("returned", new Date(now.getTime() - day), now), false);
  });

  it("needs the shop and every item rated, text optional and trimmed", () => {
    const ids = ["a", "b"];
    assert.deepEqual(checkReview({ shopRating: 5, items: [{ id: "a", rating: 4, text: "  Lovely  " }, { id: "b", rating: 3, text: "   " }, { id: "x", rating: 1 }] }, ids), {
      ok: true,
      review: { shopRating: 5, items: [{ id: "a", rating: 4, text: "Lovely" }, { id: "b", rating: 3, text: null }] },
    });
    assert.deepEqual(checkReview({ items: [] }, ids), { ok: false, problem: "shop_rating" });
    assert.deepEqual(checkReview({ shopRating: 4, items: [{ id: "a", rating: 4 }] }, ids), { ok: false, problem: "item_rating" });
    assert.deepEqual(checkReview({ shopRating: 4, items: [{ id: "a", rating: 6 }, { id: "b", rating: 2 }] }, ids), { ok: false, problem: "item_rating" });
    assert.deepEqual(checkReview({ shopRating: 4.5, items: [] }, []), { ok: false, problem: "shop_rating" });
    assert.deepEqual(checkReview({ shopRating: 4, items: [{ id: "a", rating: 4, text: "x".repeat(REVIEW_TEXT_MAX + 1) }, { id: "b", rating: 2 }] }, ids), { ok: false, problem: "text" });
  });

  it("shows reviewers by first name and initial, ratings to one decimal and half stars", () => {
    assert.equal(reviewerName("  salma   el tazi "), "salma T.");
    assert.equal(reviewerName("Youssef"), "Youssef");
    assert.equal(reviewerName("سلمى التازي"), "سلمى ا.");
    assert.equal(formatRating(467), "4.7");
    assert.equal(formatRating(500), "5.0");
    assert.equal(starsOf(467), 4.5);
    assert.equal(starsOf(480), 5);
    assert.equal(starsOf(420), 4);
  });
});

describe("order updates", () => {
  it("tells the buyer about the shop's and the system's moves, never their own", () => {
    assert.equal(buyerUpdateOf("confirmed", "shop", null), "confirmed");
    assert.equal(buyerUpdateOf("shipped", "admin", null), "shipped");
    assert.equal(buyerUpdateOf("rejected", "shop", "out_of_stock"), "rejected");
    assert.equal(buyerUpdateOf("cancelled", "shop", "unreachable"), "cancelled");
    assert.equal(buyerUpdateOf("cancelled", "system", "timeout"), "timeout");
    assert.equal(buyerUpdateOf("cancelled", "buyer", "buyer"), null);
    assert.equal(buyerUpdateOf("returned", "shop", null), null);
  });

  it("tells the shop when an order closes without them", () => {
    assert.equal(shopUpdateOf("cancelled", "buyer", "buyer"), "buyer_cancelled");
    assert.equal(shopUpdateOf("cancelled", "admin", null), "admin_cancelled");
    assert.equal(shopUpdateOf("cancelled", "system", "timeout"), "timeout");
    assert.equal(shopUpdateOf("cancelled", "shop", "other"), null);
    assert.equal(shopUpdateOf("confirmed", "shop", null), null);
  });
});

describe("seller orders", () => {
  it("offers only moves the order rules let a shop make", () => {
    for (const status of ORDER_STATUSES) {
      const { primary, secondary } = shopActions(status);
      for (const to of [primary, secondary]) {
        if (to) assert.equal(checkMove(status, to, "shop").allowed, true, `${status} → ${to}`);
      }
    }
    assert.deepEqual(shopActions("placed"), { primary: "confirmed", secondary: "rejected" });
    assert.deepEqual(shopActions("delivered"), { primary: null, secondary: null });
    assert.equal(isShopMove("placed", "shipped"), false);
    assert.equal(isShopMove("shipped", "returned"), true);
  });

  it("puts every status in exactly one tab", () => {
    for (const status of ORDER_STATUSES) {
      const tabs = Object.entries(TAB_STATUSES).filter(([, statuses]) => statuses.includes(status)).map(([tab]) => tab);
      assert.deepEqual(tabs, [tabOfStatus(status)]);
    }
  });

  it("asks a reason to decline, and a note for other", () => {
    assert.deepEqual(checkDecline("confirmed", undefined, undefined), { ok: true, reason: null, note: null });
    assert.deepEqual(checkDecline("rejected", "nope", ""), { ok: false, problem: "reason" });
    assert.deepEqual(checkDecline("rejected", "other", " "), { ok: false, problem: "note" });
    assert.deepEqual(checkDecline("cancelled", "other", "  Wrong  address "), { ok: true, reason: "other", note: "Wrong address" });
    assert.deepEqual(checkDecline("rejected", "out_of_stock", ""), { ok: true, reason: "out_of_stock", note: null });
    assert.deepEqual(checkDecline("rejected", "out_of_stock", "x".repeat(201)), { ok: false, problem: "note" });
  });

  it("counts the hours left to confirm", () => {
    const placed = new Date("2026-12-20T10:00:00Z");
    assert.equal(hoursToConfirm(placed, new Date("2026-12-20T10:00:00Z")), 48);
    assert.equal(hoursToConfirm(placed, new Date("2026-12-22T09:30:00Z")), 1);
    assert.equal(hoursToConfirm(placed, new Date("2026-12-22T10:00:00Z")), 0);
  });
});

describe("team", () => {
  const token = "a".repeat(40) + "-_Z";
  it("checks invitation tokens", () => {
    assert.equal(isInviteToken(token), true);
    assert.equal(isInviteToken(token.slice(1)), false);
    assert.equal(isInviteToken(`${token}!`.slice(1)), false);
  });
  it("says whether a link still works", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    const later = new Date(now.getTime() + INVITE_DAYS * 86_400_000);
    assert.equal(inviteState({ usedAt: null, expiresAt: later }, now), "open");
    assert.equal(inviteState({ usedAt: now, expiresAt: later }, now), "used");
    assert.equal(inviteState({ usedAt: null, expiresAt: now }, now), "expired");
  });
  it("builds and reads links", () => {
    const link = inviteLink("https://neemai.app/", token);
    assert.equal(link, `https://neemai.app/join/${token}`);
    assert.equal(inviteTokenIn(link), token);
    assert.equal(inviteTokenIn(`Join my shop on Neem: ${link}?x=1`), token);
    assert.equal(inviteTokenIn(`neemaiapp://join/${token}`), token);
    assert.equal(inviteTokenIn(` ${token} `), token);
    assert.equal(inviteTokenIn("https://neemai.app/join/short"), null);
  });
  it("shows member names", () => {
    assert.equal(memberName("Salma", "tazi"), "Salma T.");
    assert.equal(memberName("Salma", null), "Salma");
    assert.equal(memberName(" ", ""), null);
  });
});

describe("catalog edit", () => {
  const categories = new Set(["serums", "cleansers"]);
  const base = { name: "  Hydra   Calm Gel ", categoryId: "serums", description: { fr: " Légère ", en: "" }, ingredients: "Aqua, Glycerin;\nNiacinamide.", ingredientSource: "label", concerns: ["dryness", "dark_circles", "dryness"], simulation: "eligible" };
  it("tidies the name, keeps written languages and reads the INCI text", () => {
    const result = checkCatalogEdit(base, categories);
    assert.deepEqual(result, { ok: true, edit: { name: "Hydra Calm Gel", categoryId: "serums", description: { fr: "Légère" }, ingredients: { inci: ["Aqua", "Glycerin", "Niacinamide"], source: "label" }, concerns: ["dryness", "dark_circles"], simulation: "eligible" } });
  });
  it("allows no ingredient list, and then needs no source", () => {
    const result = checkCatalogEdit({ ...base, ingredients: "", ingredientSource: undefined }, categories);
    assert.ok(result.ok && result.edit.ingredients === null);
  });
  it("refuses bad fields", () => {
    assert.deepEqual(checkCatalogEdit({ ...base, name: "x" }, categories), { ok: false, problem: "name" });
    assert.deepEqual(checkCatalogEdit({ ...base, categoryId: "tools" }, categories), { ok: false, problem: "category" });
    assert.deepEqual(checkCatalogEdit({ ...base, description: { fr: "a".repeat(1501) } }, categories), { ok: false, problem: "description" });
    assert.deepEqual(checkCatalogEdit({ ...base, ingredientSource: "ai" }, categories), { ok: false, problem: "ingredients" });
    assert.deepEqual(checkCatalogEdit({ ...base, concerns: ["cancer"] }, categories), { ok: false, problem: "concerns" });
    assert.deepEqual(checkCatalogEdit({ ...base, concerns: undefined }, categories), { ok: false, problem: "concerns" });
    assert.deepEqual(checkCatalogEdit({ ...base, simulation: "proposed_yes" }, categories), { ok: false, problem: "simulation" });
    assert.deepEqual(checkCatalogEdit(null, categories), { ok: false, problem: "name" });
  });
});

describe("corrections", () => {
  const categories = new Set(["serums", "cleansers"]);
  const current = { name: "Hydra Calm", categoryId: "serums", description: "Une crème.", ingredients: ["Aqua", "Glycerin"] };
  const form = (change: Partial<CorrectionForm>): CorrectionForm => ({ fields: [], name: current.name, categoryId: current.categoryId, description: current.description, ingredients: "Aqua, Glycerin", note: "", ...change });
  it("keeps only the chosen fields that change, the description in the seller's language", () => {
    const result = checkCorrectionForm(form({ fields: ["name", "description", "ingredients"], name: " Hydra  Calm Gel ", description: "Un gel.", ingredients: "Aqua; Glycerin; Niacinamide" }), "fr", categories, current);
    assert.deepEqual(result.clean, { changes: { name: "Hydra Calm Gel", description: { fr: "Un gel." }, ingredients: ["Aqua", "Glycerin", "Niacinamide"] }, note: null });
  });
  it("refuses a fix that changes nothing", () => {
    const result = checkCorrectionForm(form({ fields: ["name", "category", "ingredients"], ingredients: "aqua, glycerin" }), "fr", categories, current);
    assert.deepEqual(result.problems, { name: "unchanged", category: "unchanged", ingredients: "unchanged" });
    assert.equal(result.clean, null);
  });
  it("needs a field, and a note for something else", () => {
    assert.deepEqual(checkCorrectionForm(form({}), "en", categories, current).problems, { fields: "missing" });
    assert.deepEqual(checkCorrectionForm(form({ fields: ["other"] }), "en", categories, current).problems, { note: "missing" });
    assert.deepEqual(checkCorrectionForm(form({ fields: ["other"], note: "The photo shows the old pack" }), "en", categories, current).clean, { changes: {}, note: "The photo shows the old pack" });
  });
  it("refuses empty, unknown or too long values", () => {
    const result = checkCorrectionForm(form({ fields: ["category", "description", "ingredients"], categoryId: "tools", description: " ", ingredients: "" , note: "a".repeat(501) }), "ar", categories, current);
    assert.deepEqual(result.problems, { category: "missing", description: "missing", ingredients: "missing", note: "too_long" });
  });
});
