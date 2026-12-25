import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { shareByCategory } from "./recommend.ts";

const p = (id: string, categoryId: string) => ({ id, categoryId });
const ids = (list: { id: string }[]) => list.map((item) => item.id).join(" ");

describe("cart recommendations", () => {
  const ranked = [p("s1", "serums"), p("s2", "serums"), p("m1", "masks"), p("s3", "serums"), p("c1", "suncare")];

  it("lets the cart's categories take turns, then the rest", () => {
    assert.equal(ids(shareByCategory(ranked, ["suncare", "serums"], 10)), "c1 s1 s2 s3 m1");
  });
  it("keeps the ranking when the cart has one category, and the limit", () => {
    assert.equal(ids(shareByCategory(ranked, ["serums", "serums"], 4)), "s1 s2 s3 m1");
  });
  it("falls back to the ranking when nothing shares a category", () => {
    assert.equal(ids(shareByCategory(ranked, ["perfume"], 10)), "s1 s2 m1 s3 c1");
  });
});
