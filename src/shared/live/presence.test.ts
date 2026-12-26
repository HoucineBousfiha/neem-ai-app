import assert from "node:assert/strict";
import { it, mock } from "node:test";

import { createPresence } from "./presence.ts";
import { MAX_CHATS_WATCHED, readChatView, TYPING_LASTS_MS } from "./protocol.ts";

it("knows who is there and who is typing, and forgets both after a cut", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const presence = createPresence();
  let told = 0;
  presence.subscribe(() => told++);
  const now = () => [[...presence.get().online], [...presence.get().typing]];
  presence.hear({ side: "buyer", key: "argan", online: true });
  presence.hear({ side: "buyer", key: "argan", online: true });
  assert.equal(told, 1);
  presence.hear({ side: "buyer", key: "argan", typing: true });
  assert.deepEqual(now(), [["buyer|argan"], ["buyer|argan"]]);
  // Said again in time, it goes on; then it is over by itself.
  mock.timers.tick(TYPING_LASTS_MS - 100);
  presence.hear({ side: "buyer", key: "argan", typing: true });
  mock.timers.tick(TYPING_LASTS_MS - 100);
  assert.deepEqual(now()[1], ["buyer|argan"]);
  mock.timers.tick(200);
  assert.deepEqual(now(), [["buyer|argan"], []]);
  presence.hear({ side: "buyer", key: "argan", typing: true });
  presence.hear({ side: "buyer", key: "argan", online: false });
  assert.deepEqual(now(), [[], []]);
  presence.hear({ side: "shop", key: "x", online: true });
  presence.hear(null);
  assert.deepEqual(now(), [[], []]);
  mock.timers.reset();
});

it("reads only a chat view that makes sense", () => {
  const id = "0b0e6f5e-1111-4222-8333-944445555666";
  assert.deepEqual(readChatView({ side: "buyer", keys: ["argan", "argan", "No!", 4], open: "rose" }), { side: "buyer", keys: ["rose", "argan"], open: "rose" });
  assert.deepEqual(readChatView({ side: "shop", keys: [id, "argan"], open: "argan" }), { side: "shop", keys: [id], open: null });
  for (const bad of [null, {}, { side: "admin", keys: [id] }, { side: "shop", keys: "x" }, { side: "shop", keys: [] }]) assert.equal(readChatView(bad), null);
  assert.equal(readChatView({ side: "buyer", keys: Array.from({ length: 80 }, (_, i) => `shop-${i}`), open: null })?.keys.length, MAX_CHATS_WATCHED);
});
