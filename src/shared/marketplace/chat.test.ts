/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { askedFor, bringsOf, type ChatMessage, endsGroup, fileName, keptMessages, lastSeen, MAX_MESSAGE, messageText, needsWords, type PendingMessage, readSending, shownMessages } from "./chat.ts";

const message = (id: string, minute: number, from: ChatMessage["from"] = "buyer"): ChatMessage => ({ id, from, text: id, at: `2026-12-26T10:0${minute}:00.000Z`, about: null, removed: false });
const pending = (id: string, state: PendingMessage["state"] = "sending"): PendingMessage => ({ ...message(id, 0), state });

describe("chat", () => {
  it("keeps a message as written, without the empty space around it", () => {
    assert.equal(messageText("  Bonjour\r\n\n\n\nDispo ? "), "Bonjour\n\nDispo ?");
    for (const nothing of ["", "  \n ", null, 3, "x".repeat(MAX_MESSAGE + 1)]) assert.equal(messageText(nothing), null);
  });

  it("shows each message once, in order, the ones on their way last", () => {
    const shown = shownMessages([message("a", 1)], [message("c", 3), message("b", 2), message("a", 1)], [pending("c"), pending("d", "failed")]);
    assert.deepEqual(shown.map(({ id, state }) => [id, state]), [["a", undefined], ["b", undefined], ["c", undefined], ["d", "failed"]]);
  });

  it("says which of my messages was seen last", () => {
    const messages = [message("a", 1), message("b", 2, "shop"), message("c", 3), pending("d")];
    assert.equal(lastSeen(messages, "buyer", "2026-12-26T10:02:30.000Z"), "a");
    assert.equal(lastSeen(messages, "buyer", "2026-12-26T10:09:00.000Z"), "c");
    assert.equal(lastSeen(messages, "buyer", null), null);
  });

  it("keeps what was on screen when the latest page is read again, and starts over after a gap", () => {
    const kept = [message("a", 1), message("b", 2)];
    assert.deepEqual(keptMessages(kept, [message("b", 2), message("c", 3)], true), { messages: [message("a", 1), message("b", 2), message("c", 3)], restarted: false });
    assert.deepEqual(keptMessages(kept, [message("d", 4)], true), { messages: [message("d", 4)], restarted: true });
    // A message Neem removed is shown as removed.
    assert.equal(keptMessages(kept, [{ ...message("b", 2), text: "", removed: true }], false).messages[1]?.removed, true);
  });

  it("shows the time under the last of a few in a row", () => {
    assert.equal(endsGroup(message("a", 1), message("b", 2)), false);
    assert.equal(endsGroup(message("a", 1), message("b", 2, "shop")), true);
    assert.equal(endsGroup(message("a", 1), message("b", 9)), true);
    assert.equal(endsGroup(message("a", 1), undefined), true);
  });

  it("hears the usual questions in the languages people write them in", () => {
    const heard: [string, string[]][] = [
      ["Is it still available?", ["available"]],
      ["Salam, chhal taman?", ["available"]],
      ["wach kayn ?", ["available"]],
      ["بشحال هذا السيروم؟", ["available"]],
      ["Combien coûte la livraison à Fès ?", ["deliveryTime", "available"]],
      ["chhal f tawsil", ["deliveryTime", "available"]],
      ["متى التوصيل؟", ["deliveryTime"]],
      ["Où est ma commande ?", ["whereOrder"]],
      ["fin wslat", ["whereOrder"]],
      ["أين طلبي", ["whereOrder"]],
      ["Je veux un remboursement", ["returns"]],
      ["Merci beaucoup !", []],
      ["شكرا", []],
    ];
    for (const [text, asked] of heard) assert.deepEqual(askedFor(text), asked, text);
  });

  it("takes from each side only what it can send", () => {
    const concerns = ["acne", "redness", "dryness", "dark_spots"];
    const read = (side: "buyer" | "shop", body: object) => readSending(side, body as Record<string, unknown>, concerns);
    assert.deepEqual(read("buyer", {}), { kind: "text" });
    assert.deepEqual(read("buyer", { kind: "ask", ask: "returns" }), { kind: "ask", ask: "returns" });
    assert.deepEqual(read("shop", { kind: "answer", to: "available" }), { kind: "answer", to: "available" });
    assert.deepEqual(read("shop", { kind: "simulate" }), { kind: "simulate" });
    assert.deepEqual(read("buyer", { kind: "wish", concerns: ["acne", "acne", "magic", "redness", "dryness", "dark_spots"], budget: 20_000 }), { kind: "wish", concerns: ["acne", "redness", "dryness"], budget: 20_000 });
    assert.deepEqual(read("buyer", { kind: "wish", concerns: ["acne"], budget: 1 }), { kind: "wish", concerns: ["acne"], budget: null });
    assert.deepEqual(read("shop", { kind: "file", fileId: "abcdef123456", name: "a/b\n.PDF" }), { kind: "file", fileId: "abcdef123456", name: "a b.pdf" });
    for (const [side, body] of [
      ["shop", { kind: "ask", ask: "returns" }],
      ["shop", { kind: "wish", concerns: ["acne"] }],
      ["buyer", { kind: "answer", to: "available" }],
      ["buyer", { kind: "simulate" }],
      ["buyer", { kind: "ask", ask: "nothing" }],
      ["buyer", { kind: "wish", concerns: ["magic"] }],
      ["buyer", { kind: "photo", fileId: "../../x" }],
      ["buyer", { kind: "toString" }],
    ] as const) assert.equal(read(side, body), null, JSON.stringify(body));
  });

  it("names a file in one line, always a PDF, without tricks", () => {
    assert.equal(fileName("Ordonnance.pdf"), "Ordonnance.pdf");
    assert.equal(fileName("photo\u202Efdp.exe"), "photo fdp.exe.pdf");
    assert.equal(fileName(null), "document.pdf");
    assert.equal(fileName("x".repeat(300)).length, 84);
  });

  it("goes without words only when it brings something", () => {
    assert.deepEqual([needsWords("text", null), needsWords("text", { product: "a" }), needsWords("ask", { product: "a" }), needsWords("photo", null)], [true, false, true, false]);
    assert.deepEqual([bringsOf("text", "Hi", "product"), bringsOf("text", "", "order"), bringsOf("photo", "", null), bringsOf("answer", "In stock", null)], [null, "order", "photo", null]);
  });
});
