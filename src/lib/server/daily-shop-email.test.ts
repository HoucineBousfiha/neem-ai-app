import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { firstDeadline, type ShopTodo, worthAnEmail } from "../../shared/marketplace/daily-email.ts";
import { dailyShopEmail } from "./daily-shop-email.ts";

const none: ShopTodo = { confirm: 0, oldestOrderAt: null, ship: 0, returns: 0, messages: 0, soldOut: 0 };
const now = new Date("2026-12-28T07:00:00Z");
const write = (locale: string | null, todo: ShopTodo) => dailyShopEmail({ locale, firstName: "Salma", shop: "A <b> & Co", todo, now, website: "https://neem.test" });

describe("the shop's morning email", () => {
  it("goes out only when something waits", () => {
    assert.equal(worthAnEmail(none, "2026-12-28"), false);
    for (const row of ["confirm", "ship", "returns", "messages"]) assert.equal(worthAnEmail({ ...none, [row]: 1 }, "2026-12-29"), true, row);
    // Sold-out products alone: Mondays.
    assert.equal(worthAnEmail({ ...none, soldOut: 2 }, "2026-12-28"), true);
    assert.equal(worthAnEmail({ ...none, soldOut: 2 }, "2026-12-29"), false);
  });

  it("knows when the oldest order is cancelled", () => {
    const placed = "2026-12-27T09:30:00.000Z";
    assert.equal(firstDeadline({ ...none, confirm: 1, oldestOrderAt: placed }, now)?.toISOString(), "2026-12-29T09:30:00.000Z");
    assert.equal(firstDeadline({ ...none, confirm: 1, oldestOrderAt: "2026-12-26T06:00:00.000Z" }, now), null);
    assert.equal(firstDeadline(none, now), null);
  });

  it("shows only what waits, in each language, with links to its page", () => {
    const todo = { ...none, confirm: 3, oldestOrderAt: "2026-12-27T09:30:00.000Z", messages: 2 };
    const en = write("en", todo);
    assert.equal(en.subject, "A <b> & Co: what to do today");
    assert.ok(en.html.includes("A &lt;b&gt; &amp; Co"));
    assert.ok(!en.html.includes("<b> &"));
    assert.ok(en.text.includes("Orders to confirm: 3") && en.text.includes("Unread conversations: 2"));
    assert.ok(!en.text.includes("Products sold out"));
    assert.ok(en.text.includes("Tuesday"));
    assert.ok(en.html.includes("https://neem.test/seller/messages"));
    const ar = write("ar", todo);
    assert.ok(ar.html.includes('dir="rtl"') && ar.html.includes("https://neem.test/ar/seller/orders"));
    for (const locale of ["en", "fr", "ar", null]) assert.ok(!/\{\{|undefined/.test(write(locale, todo).html));
  });
});
