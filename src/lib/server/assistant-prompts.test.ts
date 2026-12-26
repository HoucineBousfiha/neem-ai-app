/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ASSISTANT_TOOLS,
  assistantInstructions,
  untilWords,
  cleanReply,
  HISTORY_MESSAGES,
  historyInput,
  parseToolCall,
  toolOutput,
} from "./assistant-prompts.ts";
import { functionCalls, outputText } from "./openai.ts";

const SCAN = "11111111-1111-4111-8111-111111111111";

describe("parseToolCall", () => {
  it("accepts well-formed calls and normalizes their arguments", () => {
    assert.deepEqual(parseToolCall("get_routines", "{}"), { name: "get_routines" });
    assert.deepEqual(parseToolCall("list_scanned_products", '{"search":"  cerave  "}'), { name: "list_scanned_products", search: "cerave" });
    assert.deepEqual(parseToolCall("list_scanned_products", '{"search":null}'), { name: "list_scanned_products", search: null });
    assert.deepEqual(parseToolCall("propose_simulation", JSON.stringify({ scan_id: SCAN, confirm_repeat: true })), {
      name: "propose_simulation",
      scanId: SCAN,
      confirmRepeat: true,
    });
  });

  it("never treats anything but a literal true as a confirmed repeat", () => {
    const call = parseToolCall("propose_simulation", JSON.stringify({ scan_id: SCAN, confirm_repeat: "true" }));
    assert.equal(call?.name === "propose_simulation" && call.confirmRepeat, false);
  });

  it("refuses unknown tools, bad JSON, missing ids and values outside the enums", () => {
    assert.equal(parseToolCall("delete_account", "{}"), null);
    assert.equal(parseToolCall("get_simulation", "{not json"), null);
    assert.equal(parseToolCall("get_simulation", "{}"), null);
    assert.equal(parseToolCall("propose_routine_change", JSON.stringify({ routine_id: SCAN, change: "delete" })), null);
    assert.equal(parseToolCall("propose_task_done", JSON.stringify({ routine_id: SCAN, slot: "noon" })), null);
  });

  it("reads a report request: complete without a period, a period of 7, 30 or 90 days", () => {
    assert.deepEqual(parseToolCall("prepare_report", JSON.stringify({ kind: "complete", days: "90" })), { name: "prepare_report", kind: "complete", days: null });
    assert.deepEqual(parseToolCall("prepare_report", JSON.stringify({ kind: "period", days: "7" })), { name: "prepare_report", kind: "period", days: 7 });
    assert.deepEqual(parseToolCall("prepare_report", JSON.stringify({ kind: "period", days: "none" })), { name: "prepare_report", kind: "period", days: 30 });
    assert.equal(parseToolCall("prepare_report", JSON.stringify({ kind: "yearly", days: "30" })), null);
  });

  it("reads a product search, dropping what it can't use", () => {
    assert.deepEqual(
      parseToolCall("search_listings", JSON.stringify({ query: " serum ", concern: "dark_spots", max_price_mad: 200, only_simulatable: true, sort: "cheapest" })),
      { name: "search_listings", query: "serum", concern: "dark_spots", maxPriceMad: 200, onlySimulatable: true, cheapestFirst: true },
    );
    assert.deepEqual(
      parseToolCall("search_listings", JSON.stringify({ query: null, concern: "baldness", max_price_mad: -5, only_simulatable: "true", sort: "best_match" })),
      { name: "search_listings", query: null, concern: null, maxPriceMad: null, onlySimulatable: false, cheapestFirst: false },
    );
  });

  it("reads an order number however it was typed", () => {
    assert.deepEqual(parseToolCall("get_order_status", '{"order_number":"#nm-abc234"}'), { name: "get_order_status", number: "NM-ABC234" });
    assert.deepEqual(parseToolCall("get_order_status", '{"order_number":"Latest"}'), { name: "get_order_status", number: "latest" });
    assert.equal(parseToolCall("get_order_status", "{}"), null);
  });

  it("has a parser for every tool the model is offered", () => {
    for (const tool of ASSISTANT_TOOLS) {
      const args = Object.fromEntries(
        Object.entries((tool.parameters as { properties: Record<string, { enum?: string[]; type?: unknown }> }).properties).map(([key, schema]) => [
          key,
          schema.enum ? schema.enum[0] : schema.type === "boolean" ? false : SCAN,
        ]),
      );
      assert.ok(parseToolCall(tool.name, JSON.stringify(args)), tool.name);
    }
  });

  it("offers strict schemas only (every property required, nothing extra)", () => {
    for (const tool of ASSISTANT_TOOLS) {
      const schema = tool.parameters as { properties: object; required: string[]; additionalProperties: boolean };
      assert.deepEqual(schema.required, Object.keys(schema.properties), tool.name);
      assert.equal(schema.additionalProperties, false, tool.name);
    }
  });
});

describe("historyInput", () => {
  it("keeps the latest messages and notes each offered action's current status", () => {
    const messages = Array.from({ length: HISTORY_MESSAGES + 4 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: `m${i}` }));
    messages[messages.length - 1] = { role: "assistant", content: "Ready when you are.", actions: [{ label: "start a simulation of X", status: "completed" }] } as never;
    const input = historyInput(messages);
    assert.equal(input.length, HISTORY_MESSAGES);
    assert.deepEqual(input[0], { role: "user", content: "m4" });
    assert.match(String(input.at(-1)!.content), /\[Action card: start a simulation of X — done\]/);
  });
});

describe("assistantInstructions", () => {
  it("asks for the user's language and states the account summary", () => {
    const text = assistantInstructions({ locale: "ar", firstName: null, today: "2026-10-19", hasProfile: false, scans: 2, routines: 0, simulations: 1, allowance: null });
    assert.match(text, /Always answer in Modern Standard Arabic/);
    assert.match(text, /skin profile not set up yet; 2 scanned product\(s\); 0 routine\(s\); 1 simulation\(s\)/);
    assert.match(text, /not medical advice/);
  });

  it("keeps the assistant to skincare and the user's Neem data", () => {
    const text = assistantInstructions({ locale: "fr", firstName: null, today: "2026-10-19", hasProfile: true, scans: 0, routines: 0, simulations: 0, allowance: null });
    assert.match(text, /Everything else is out of scope/);
    assert.match(text, /don't answer it, don't ask what they meant, don't call tools/);
    assert.match(text, /reply only with a short apology in French/);
  });
});

describe("assistant and shopping", () => {
  const text = assistantInstructions({ locale: "en", firstName: null, today: "2026-12-26", hasProfile: true, scans: 0, routines: 0, simulations: 0, allowance: null });

  it("recommends only products the search returned, with no medical claims", () => {
    assert.match(text, /Recommend only products it returned in this turn/);
    assert.match(text, /Never say it treats, cures or heals anything/);
    assert.match(text, /never a delivery date or a guess/);
  });

  it("leaves an order number as it is", () => {
    assert.equal(cleanReply("Order NM-ABC234 is on its way."), "Order NM-ABC234 is on its way.");
  });
});

describe("assistant and the daily simulations", () => {
  const base = { locale: "en" as const, firstName: null, today: "2026-10-22", hasProfile: true, scans: 1, routines: 1, simulations: 6 };
  const now = new Date("2026-10-22T12:00:00Z");

  it("knows the rule: 5 in any rolling 24 hours, and not to propose one with none left", () => {
    const text = assistantInstructions({ ...base, allowance: null });
    assert.match(text, /up to 5 new simulations in any rolling 24 hours/);
    assert.match(text, /With none left, don't call propose_simulation/);
  });

  it("is told how many are left and how soon the next one frees up", () => {
    const left = assistantInstructions({ ...base, allowance: { limit: 5, remaining: 3, nextAt: "2026-10-22T14:10:00Z" }, now });
    assert.match(left, /simulations left in the last 24 hours: 3 of 5; the next one frees up in about 2 h 10 min/);
    const none = assistantInstructions({ ...base, allowance: { limit: 5, remaining: 0, nextAt: "2026-10-22T12:45:00Z" }, now });
    assert.match(none, /0 of 5; the next one frees up in about 45 min/);
    // Nothing used: no "next one" to mention.
    assert.match(assistantInstructions({ ...base, allowance: { limit: 5, remaining: 5, nextAt: null }, now }), /5 of 5\./);
    assert.equal(untilWords("2026-10-22T15:00:00Z", now), "about 3 h");
  });
});

describe("cleanReply", () => {
  it("turns markdown into the plain text the app shows", () => {
    assert.equal(cleanReply("## Your routine\n\n\n- **Morning**: cleanser\n* Evening: [serum](https://x.y)"), "Your routine\n\n• Morning: cleanser\n• Evening: serum");
  });

  it("drops dashes and underscores used as punctuation, keeping names as printed", () => {
    assert.equal(cleanReply("Yes—I can help. Use it 2-3 times a week – gently."), "Yes, I can help. Use it 2 to 3 times a week, gently.");
    assert.equal(cleanReply("Utilisez-le 1–2 fois — doucement.", "fr"), "Utilisez-le 1 à 2 fois, doucement.");
    assert.equal(cleanReply("It targets dark_spots and uneven_tone - mostly."), "It targets dark spots and uneven tone, mostly.");
    assert.equal(cleanReply("Contains PEG-100 Stearate and C12-15 Alkyl Benzoate."), "Contains PEG-100 Stearate and C12-15 Alkyl Benzoate.");
  });
});

describe("toolOutput", () => {
  it("passes small results through and cuts large ones down", () => {
    assert.equal(toolOutput({ a: 1 }), '{"a":1}');
    const big = toolOutput({ text: "x".repeat(20_000) }, 1000);
    assert.ok(big.length < 1200);
    assert.equal((JSON.parse(big) as { truncated: boolean }).truncated, true);
  });
});

describe("Responses API output", () => {
  const output = [
    { type: "reasoning", id: "rs_1", encrypted_content: "…" },
    { type: "function_call", call_id: "call_1", name: "get_routines", arguments: "{}" },
    { type: "message", content: [{ type: "output_text", text: "Hello" }, { type: "output_text", text: "there" }] },
  ];

  it("reads the function calls and the visible text", () => {
    assert.deepEqual(functionCalls(output), [{ callId: "call_1", name: "get_routines", arguments: "{}" }]);
    assert.equal(outputText(output), "Hello\nthere");
    assert.equal(outputText([{ type: "reasoning" }]), null);
  });

  it("reports a refusal as a non-retryable provider error", () => {
    assert.throws(() => outputText([{ type: "message", content: [{ type: "refusal", refusal: "no" }] }]), { name: "ProviderError", code: "refused" });
  });
});
