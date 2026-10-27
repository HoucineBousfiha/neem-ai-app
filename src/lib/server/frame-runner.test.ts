/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type CheckOutcome, type DayZeroDeps, type FrameDeps, type GenerateOutcome, runDayZero, runFrame } from "./frame-runner.ts";

type Verdict = Omit<CheckOutcome, "check">;

function deps(generations: GenerateOutcome[], checks: Verdict[]) {
  const log: string[] = [];
  const d: FrameDeps = {
    generate: async (attempt, correction) => {
      log.push(`generate:${attempt}:${correction}`);
      const next = generations.shift();
      if (!next) throw new Error("provider down");
      return next;
    },
    check: async (path): Promise<CheckOutcome> => {
      log.push(`check:${path}`);
      return { ...(checks.shift() ?? ok), check: {} };
    },
    complete: async (path, check) => {
      log.push(`complete:${path}${check.accepted_off_target ? ":off-target" : ""}`);
    },
    fail: async (code) => {
      log.push(`fail:${code}`);
    },
  };
  return { d, log };
}

const image = (imagePath: string): GenerateOutcome => ({ ok: true, imagePath, usage: null });
const ok: Verdict = { identityOk: true, verdict: "ok", deviation: 0.05 };
const tooLittle = (deviation: number): Verdict => ({ identityOk: true, verdict: "too_little", deviation });
const tooMuch = (deviation: number): Verdict => ({ identityOk: true, verdict: "too_much", deviation });
const lostIdentity: Verdict = { identityOk: false, verdict: "ok", deviation: 0 };

describe("runFrame", () => {
  it("stores a frame that keeps the person and shows the planned change after one paid try", async () => {
    const { d, log } = deps([image("a.png")], [ok]);
    assert.equal(await runFrame(d, 2), "completed");
    assert.deepEqual(log, ["generate:1:null", "check:a.png", "complete:a.png"]);
  });

  it("tries again asking for more change when the first shows too little", async () => {
    const { d, log } = deps([image("a.png"), image("b.png")], [tooLittle(0.2), ok]);
    assert.equal(await runFrame(d, 2), "completed");
    assert.deepEqual(log, ["generate:1:null", "check:a.png", "generate:2:too_little", "check:b.png", "complete:b.png"]);
  });

  it("asks for less when the first overshoots", async () => {
    const { d, log } = deps([image("a.png"), image("b.png")], [tooMuch(0.4), ok]);
    await runFrame(d, 2);
    assert.equal(log[2], "generate:2:too_much");
  });

  it("asks to keep the person after a lost identity", async () => {
    const { d, log } = deps([image("a.png"), image("b.png")], [lostIdentity, ok]);
    await runFrame(d, 2);
    assert.equal(log[2], "generate:2:identity");
  });

  it("keeps the attempt closest to the plan when none hits it, without a third paid try", async () => {
    const { d, log } = deps([image("a.png"), image("b.png"), image("c.png")], [tooLittle(0.3), tooMuch(0.1)]);
    assert.equal(await runFrame(d, 2), "completed");
    assert.equal(log.filter((l) => l.startsWith("generate")).length, 2);
    assert.equal(log.at(-1), "complete:b.png:off-target");
  });

  it("never keeps an attempt that lost the person", async () => {
    const { d, log } = deps([image("a.png"), image("b.png")], [lostIdentity, lostIdentity]);
    assert.equal(await runFrame(d, 2), "failed");
    assert.equal(log.at(-1), "fail:identity_check_failed");
  });

  it("stores an unmeasurable frame (e.g. the checker was down) rather than paying again", async () => {
    const { d, log } = deps([image("a.png")], [{ identityOk: true, verdict: "unmeasured", deviation: 0 }]);
    assert.equal(await runFrame(d, 2), "completed");
    assert.equal(log.at(-1), "complete:a.png");
  });

  it("fails at once on a permanent provider error", async () => {
    const { d, log } = deps([{ ok: false, code: "provider_refused" }], []);
    assert.equal(await runFrame(d, 2), "failed");
    assert.deepEqual(log, ["generate:1:null", "fail:provider_refused"]);
  });

  it("keeps a usable earlier attempt when the provider goes down on the second", async () => {
    const { d, log } = deps([image("a.png")], [tooLittle(0.2)]);
    assert.equal(await runFrame(d, 2), "completed");
    assert.equal(log.at(-1), "complete:a.png:off-target");
  });

  it("never keeps an attempt that looks no better than Day 0, and uses the next try instead", async () => {
    const unchanged: Verdict = { identityOk: true, verdict: "too_little", deviation: 0.5, improved: false };
    const { d, log } = deps([image("a.png"), image("b.png"), image("c.png")], [unchanged, unchanged, tooLittle(0.3)]);
    assert.equal(await runFrame(d, 3), "completed");
    assert.deepEqual(log.slice(-3), ["generate:3:too_little", "check:c.png", "complete:c.png:off-target"]);
  });

  it("fails rather than show a frame that never got better", async () => {
    const unchanged: Verdict = { identityOk: true, verdict: "too_little", deviation: 0.5, improved: false };
    const { d, log } = deps([image("a.png"), image("b.png")], [unchanged, unchanged]);
    assert.equal(await runFrame(d, 2), "failed");
    assert.equal(log.at(-1), "fail:no_visible_change");
  });

  it("fails the frame (not the run) when the provider stays down", async () => {
    const { d, log } = deps([], []);
    assert.equal(await runFrame(d, 2), "failed");
    assert.deepEqual(log, ["generate:1:null", "fail:provider_unavailable"]);
  });
});

describe("runDayZero", () => {
  function dayZeroDeps(generations: GenerateOutcome[], checks: { identityOk: boolean; coverage: number }[]) {
    const log: string[] = [];
    const d: DayZeroDeps = {
      generate: async (attempt, correction) => {
        log.push(`generate:${attempt}:${correction}`);
        const next = generations.shift();
        if (!next) throw new Error("provider down");
        return next;
      },
      check: async (path) => {
        log.push(`check:${path}`);
        return { ...checks.shift()!, check: {} };
      },
      settle: async (path) => {
        log.push(`settle:${path}`);
      },
    };
    return { d, log };
  }

  it("uses the first edit that keeps the person and shows every concern", async () => {
    const { d, log } = dayZeroDeps([image("a.png")], [{ identityOk: true, coverage: 1 }]);
    assert.equal(await runDayZero(d, 2), "personalized");
    assert.deepEqual(log, ["generate:1:null", "check:a.png", "settle:a.png"]);
  });

  it("asks for more when concerns are too faint, and keeps the edit that showed the most", async () => {
    const { d, log } = dayZeroDeps([image("a.png"), image("b.png")], [{ identityOk: true, coverage: 0.5 }, { identityOk: true, coverage: 0.33 }]);
    assert.equal(await runDayZero(d, 2), "personalized");
    assert.deepEqual(log, ["generate:1:null", "check:a.png", "generate:2:too_subtle", "check:b.png", "settle:a.png"]);
  });

  it("keeps an edit that shows enough of the concerns, without another paid edit", async () => {
    const { d, log } = dayZeroDeps([image("a.png"), image("b.png")], [{ identityOk: true, coverage: 0.8 }]);
    assert.equal(await runDayZero(d, 2), "personalized");
    assert.deepEqual(log, ["generate:1:null", "check:a.png", "settle:a.png"]);
  });

  it("falls back to the face model's photo when no edit kept the person", async () => {
    const { d, log } = dayZeroDeps([image("a.png"), image("b.png")], [{ identityOk: false, coverage: 1 }, { identityOk: false, coverage: 1 }]);
    assert.equal(await runDayZero(d, 2), "original");
    assert.equal(log[2], "generate:2:identity");
    assert.equal(log.at(-1), "settle:null");
  });

  it("falls back when the provider refuses or is down", async () => {
    const refused = dayZeroDeps([{ ok: false, code: "provider_refused" }], []);
    assert.equal(await runDayZero(refused.d, 2), "original");
    const down = dayZeroDeps([], []);
    assert.equal(await runDayZero(down.d, 2), "original");
    assert.deepEqual(down.log, ["generate:1:null", "settle:null"]);
  });
});
