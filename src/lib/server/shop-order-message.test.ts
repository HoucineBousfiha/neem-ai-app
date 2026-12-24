/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isOrderUpdateData, isShopOrderData } from "../push-shared.ts";
import { orderUpdateMessage, orderUpdateText, shopOrderClosedText, shopOrderMessage, shopOrderText } from "./shop-order-message.ts";

const update = { number: "NM-7K3Q9P", update: "shipped" as const, shopName: "Pharmacie Atlas", total: 29900 };

describe("order messages", () => {
  it("speak the device's language and fill in the order", () => {
    assert.match(shopOrderText("en", { number: "NM-7K3Q9P", total: 29900 }).title, /NM-7K3Q9P/);
    assert.match(orderUpdateText("fr", update).body, /299/);
    assert.match(orderUpdateText("en", { ...update, update: "confirmed" }).body, /Pharmacie Atlas/);
    assert.notEqual(orderUpdateText("ar", update).title, orderUpdateText("en", update).title);
    assert.equal(orderUpdateText("xx", update).title, orderUpdateText("en", update).title);
    assert.notEqual(shopOrderClosedText("en", { number: "NM-7K3Q9P", update: "timeout" }).body, shopOrderClosedText("en", { number: "NM-7K3Q9P", update: "buyer_cancelled" }).body);
    for (const text of [orderUpdateText("ar", { ...update, update: "timeout" }), shopOrderClosedText("fr", { number: "NM-7K3Q9P", update: "timeout" })]) {
      assert.doesNotMatch(`${text.title} ${text.body}`, /\{\{/);
    }
  });

  it("iOS: an alert carrying the order to open, one per order", () => {
    const message = orderUpdateMessage({ token: "t", platform: "ios", locale: "en" }, update);
    const apns = message.apns as { headers: Record<string, string>; payload: { body: unknown } };
    assert.ok(isOrderUpdateData(apns.payload.body));
    assert.equal(apns.headers["apns-collapse-id"], "order-update-NM-7K3Q9P");
  });

  it("Android: data only, with the text for the app to show", () => {
    const message = shopOrderMessage({ token: "t", platform: "android", locale: "ar" }, { number: "NM-7K3Q9P", total: 29900 });
    assert.equal(message.apns, undefined);
    assert.ok(isShopOrderData(message.data));
    assert.equal(typeof (message.data as Record<string, string>).title, "string");
  });
});
