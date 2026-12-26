/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MAX_WATCHED, readTopic, watchable } from "./protocol.ts";

describe("live topics", () => {
  it("name the room and what changed, without telling whose it is", () => {
    assert.deepEqual(readTopic("user:user_1|cart"), { room: "user:user_1", change: { scope: "me", what: "cart", id: null } });
    assert.deepEqual(readTopic("shop:42|orders"), { room: "shop:42", change: { scope: "shop", what: "orders", id: null } });
    assert.deepEqual(readTopic("order:abc|order"), { room: "order:abc", change: { scope: "order", what: "order", id: null } });
    assert.deepEqual(readTopic("admin|shops"), { room: "admin", change: { scope: "admin", what: "shops", id: null } });
    assert.deepEqual(readTopic("product:niacinamide|offers"), { room: "product:niacinamide", change: { scope: "product", what: "offers", id: "niacinamide" } });
  });

  it("that make no sense are left out", () => {
    for (const topic of ["", "|", "user:|cart", "cart", "user:1|", "|cart", "other:1|x", "users|x"]) assert.equal(readTopic(topic), null, topic);
  });
});

describe("what a client may follow", () => {
  it("is public pages and guest orders, never a private room", () => {
    const token = "a".repeat(43);
    assert.deepEqual(watchable(["product:a-b", "storefront:shop", `order:${token}`, "product:a-b"]), ["product:a-b", "storefront:shop", `order:${token}`]);
    assert.deepEqual(watchable(["user:1", "shop:1", "admin", "product:", "product:A b", "order:short", 5, null, "product:x|y"]), []);
    assert.deepEqual(watchable("product:a"), []);
    assert.deepEqual(watchable(["catalog:all", "catalog:else"]), ["catalog:all"]);
    assert.deepEqual(readTopic("catalog:all|products"), { room: "catalog:all", change: { scope: "catalog", what: "products", id: "all" } });
  });

  it("has a limit", () => {
    assert.equal(watchable(Array.from({ length: 500 }, (_, i) => `product:p${i}`)).length, MAX_WATCHED);
  });
});
