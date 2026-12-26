/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { decisionsFor, parseReport, REPORT_ISSUES, REPORT_KINDS } from "./reports.ts";

const id = "3f0c1c52-6f0e-4b7e-9a51-0d5b5f3a1c11";
const review = { id, kind: "review", subject: id, issue: "spam" };

describe("reports", () => {
  it("offers offensive for everything made by people or AI, as the stores ask", () => {
    for (const kind of REPORT_KINDS) assert.ok(kind === "general" || (REPORT_ISSUES[kind] as readonly string[]).includes("offensive"), kind);
  });

  it("reads a report, and what it leaves out", () => {
    assert.deepEqual(parseReport({ ...review, note: "  ", platform: "tv", day: 30, locale: "ar", inSentry: "yes" }), {
      id, kind: "review", subject: id, issue: "spam", note: null, day: 30, locale: "ar", platform: "web", appVersion: null, inSentry: false,
    });
    assert.equal(parseReport({ ...review, note: "x".repeat(5000) })?.note?.length, 2000);
    assert.equal(parseReport({ ...review, kind: "shop", subject: "derma-shop", issue: "scam" })?.subject, "derma-shop");
  });

  it("refuses what isn't one", () => {
    for (const bad of [null, {}, { ...review, id: "1" }, { ...review, kind: "toString" }, { ...review, subject: "derma-shop" }, { ...review, subject: undefined }, { ...review, issue: "scam" }, { ...review, kind: "product", subject: "../x", issue: "other" }])
      assert.equal(parseReport(bad), null, JSON.stringify(bad));
  });

  it("asks for words about a general problem only", () => {
    const general = { id, kind: "general", issue: "orders" };
    assert.equal(parseReport({ ...general, note: "short" }), null);
    assert.equal(parseReport({ ...general, note: "The cart is empty again", subject: "x" })?.subject, null);
  });

  it("removes only what the marketplace shows", () => {
    assert.ok(decisionsFor("review").includes("remove") && !decisionsFor("assistant").includes("remove"));
    assert.deepEqual(decisionsFor("analysis", "scan"), ["keep", "stop"]);
  });
});
