/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseInventory } from "../reference-inventory.ts";
import { buildSimulationPlan } from "../simulation-plan.ts";
import { parseProfileConcerns } from "../skin-profile.ts";
import {
  dayZeroPrompt,
  editPrompt,
  evaluateChange,
  holdToFinal,
  shareOfFinal,
  evaluateDayZero,
  finishFor,
  frameCheckInput,
  identityHolds,
  parseDayZeroCheck,
  parseFrameCheck,
  skinProfileInput,
} from "./simulation-prompts.ts";

const profile = parseProfileConcerns([
  { concern: "acne", severity: "high", score: 80, areas: ["forehead"] },
  { concern: "redness", severity: "mild", score: 30, areas: ["nose"] },
])!;
const relevance = {
  score: 5,
  targeted: 1,
  summary: "",
  concerns: [
    { concern: "acne" as const, match: 80, evidence: "ingredient" as const, basis: ["Salicylic Acid"], note: "" },
    { concern: "redness" as const, match: 0, evidence: "none" as const, basis: [], note: "" },
  ],
};
const plan = buildSimulationPlan(profile, relevance);
const inventory = parseInventory({
  features: [
    { concern: "acne", area: "forehead", count: 8, visibility: 50, description: "small red papules on the central forehead" },
    { concern: "redness", area: "nose", count: null, visibility: 30, description: "pinkness on the nose tip" },
  ],
})!;
const concretePlan = buildSimulationPlan(profile, relevance, inventory);

describe("an eye product's edits", () => {
  const eyes = parseProfileConcerns([{ concern: "dark_circles", severity: "moderate", score: 57, areas: ["under_eyes"] }])!;
  const concerns = [{ concern: "dark_circles" as const, match: 88, evidence: "ingredient" as const, basis: ["Caffeine"], note: "" }];
  const eyePlan = buildSimulationPlan(eyes, { ...relevance, concerns });
  it("work only under the eyes, with no overall glow", () => {
    assert.match(editPrompt(eyePlan.days[90], false, null), /Work only on the skin directly under both eyes/);
    assert.equal(finishFor(eyePlan.days[90], false), null);
    assert.match(dayZeroPrompt(eyes, null), /Work only on the skin directly under both eyes/);
  });
  it("leave a whole-face product's edits as they were", () => {
    assert.doesNotMatch(editPrompt(plan.days[90], false, null), /directly under both eyes/);
    assert.doesNotMatch(dayZeroPrompt(profile, null), /directly under both eyes/);
    assert.notEqual(finishFor(plan.days[90], false), null);
  });
});

describe("editPrompt", () => {
  it("uses only its own day's plan", () => {
    const day30 = editPrompt(plan.days[30], plan.conservative, null);
    const day90 = editPrompt(plan.days[90], plan.conservative, null);
    assert.match(day30, /"Day 30"/);
    assert.match(day90, /"Day 90"/);
    assert.notEqual(day30, day90);
    assert.ok(day30.includes(plan.days[30].changes[0].instruction));
    assert.ok(!day30.includes(plan.days[90].changes[0].instruction));
  });

  it("always asks to preserve identity and composition, and to keep natural texture", () => {
    const prompt = editPrompt(plan.days[60], false, null);
    for (const phrase of ["same person", "jawline", "hairstyle", "skin tone", "expression", "pose", "lighting", "background", "framing", "No heavy airbrushing", "porcelain", "plastic"]) {
      assert.ok(prompt.includes(phrase), phrase);
    }
    assert.match(prompt, /Leave these exactly as they are.*redness/s);
  });

  it("on a face-only input, keeps the light and the outline and adds nothing around the face", () => {
    const prompt = editPrompt(plan.days[90], false, null, false, null, true);
    for (const phrase of ["tight crop of one face", "placed back into the original photo", "thin margin of hair", "hairline and the edges of the ears", "stays plain cream", "white balance", "near the hairline"]) {
      assert.ok(prompt.includes(phrase), phrase);
    }
    assert.ok(!prompt.includes("hairstyle"));
    assert.ok(!editPrompt(plan.days[90], false, null).includes("tight crop"));
  });

  it("names concrete features and counts when the reference inventory is known", () => {
    const prompt = editPrompt(concretePlan.days[90], false, null);
    assert.match(prompt, /small red papules on the central forehead \(forehead\): about 8 today\. Remove the \d most noticeable of them completely/);
    assert.equal(concretePlan.version, 2);
  });

  it("keeps a middle day between the input and Day 90 when Day 90 is given", () => {
    const day60 = editPrompt(concretePlan.days[60], false, null, true);
    assert.match(day60, /Image 2 is the same person on Day 90/);
    assert.match(day60, /every blemish still visible in image 2 stays/);
    assert.ok(!editPrompt(concretePlan.days[60], false, null).includes("Image 2"));
    assert.match(editPrompt(concretePlan.days[60], false, "too_much", true), /clearer than image 2/);
  });

  it("finishes the timeline on a clean, healthy-looking face, growing from Day 30", () => {
    assert.deepEqual([30, 60, 90].map((d) => finishFor(plan.days[d as 30 | 60 | 90], false)), ["fresh", "even", "clean"]);
    assert.match(editPrompt(plan.days[90], false, null), /clean, clear and healthy/);
    assert.match(editPrompt(plan.days[30], false, null), /touch fresher/);
    // Overdoing it is corrected without taking the finish away.
    assert.match(editPrompt(plan.days[90], false, "too_much"), /keep the overall finish light/);
  });

  it("adds no finish without a supported change", () => {
    const unsupported = buildSimulationPlan(profile, { ...relevance, concerns: relevance.concerns.map((c) => ({ ...c, match: 0, evidence: "none" as const })) });
    assert.equal(unsupported.conservative, true);
    for (const day of [30, 60, 90] as const) {
      assert.equal(finishFor(unsupported.days[day], true), null);
      const prompt = editPrompt(unsupported.days[day], true, null);
      assert.ok(!prompt.includes("overall finish"));
      assert.match(prompt, /No airbrushing/);
    }
  });

  it("explains what the previous attempt got wrong", () => {
    assert.ok(!editPrompt(plan.days[30], false, null).includes("previous attempt"));
    assert.match(editPrompt(plan.days[30], false, "identity"), /altered the person/);
    assert.match(editPrompt(plan.days[30], false, "too_little"), /changed far too little/);
    assert.match(editPrompt(plan.days[30], false, "too_much"), /changed too much/);
  });
});

describe("frame check", () => {
  const base = {
    same_person: true,
    composition_preserved: true,
    skin_tone_preserved: true,
    realistic_texture: false,
    other_skin_changed: false,
    targets: [],
    issues: [],
  };

  it("holds identity on person, composition and tone; texture alone doesn't fail it", () => {
    assert.equal(identityHolds(parseFrameCheck(base)!), true);
    assert.equal(identityHolds(parseFrameCheck({ ...base, same_person: false })!), false);
    assert.equal(parseFrameCheck({ same_person: "yes" }), null);
  });

  it("lists the planned targets by id for the checker", () => {
    const input = JSON.parse(frameCheckInput(concretePlan.days[90]));
    assert.equal(input.targets[0].id, "f1");
    assert.equal(input.targets[0].countable, true);
    assert.equal(input.intended_finish, undefined);
    assert.match(JSON.parse(frameCheckInput(concretePlan.days[90], "clean")).intended_finish, /clean, healthy look/);
  });

  const day = concretePlan.days[90];
  const target = day.changes[0].targets[0];
  const measured = (after: number) => parseFrameCheck({ ...base, targets: [{ id: target.featureId, before_visibility: 50, after_visibility: 40, before_count: 8, after_count: after }] })!;

  it("accepts a frame whose measured fading is close to the plan", () => {
    const expected = 8 - target.fadeCount!;
    assert.equal(evaluateChange(day, measured(expected)).verdict, "ok");
  });

  it("flags too little and too much change", () => {
    assert.equal(evaluateChange(day, measured(8)).verdict, "too_little");
    // Clearing every spot is too much for Day 30's first step (Day 90 plans most of them gone).
    assert.equal(evaluateChange(concretePlan.days[30], measured(0)).verdict, "too_much");
    assert.equal(evaluateChange(day, parseFrameCheck({ ...base, other_skin_changed: true, targets: [] })!).verdict, "too_much");
    // Other skin changing only matters once the planned change itself was reached.
    const onPlan = 8 - target.fadeCount!;
    assert.equal(evaluateChange(day, { ...measured(onPlan), other_skin_changed: true }).verdict, "too_much");
    assert.equal(evaluateChange(day, { ...measured(onPlan + 1), other_skin_changed: true }).verdict, "ok");
  });

  it("holds a middle day to Day 90: further along counts as too much, and ranks last", () => {
    const within = { verdict: "ok" as const, planned: 0.5, observed: 0.45, deviation: 0.05 };
    assert.equal(holdToFinal(within, { planned: 0.5, observed: 0.6 }).verdict, "ok");
    assert.equal(holdToFinal(within, null).verdict, "ok");
    const beyond = holdToFinal({ ...within, observed: 0.9 }, { planned: 0.5, observed: 0.5 });
    assert.equal(beyond.verdict, "too_much");
    assert.equal(beyond.beyondFinal, true);
    assert.ok(beyond.deviation > 1);
  });

  it("holds a middle day to its own step of what Day 90 showed, so the timeline progresses", () => {
    // A real Plus timeline: Day 30 and 60 both faded as much as Day 90 did (0.55 vs 0.52), and both passed.
    const final = { planned: 0.8, observed: 0.52 };
    const day30 = holdToFinal({ verdict: "ok", planned: 0.31, observed: 0.55, deviation: 0.24 }, final);
    assert.equal(day30.verdict, "too_much");
    assert.equal(day30.target, 0.2);
    assert.equal(holdToFinal({ verdict: "ok", planned: 0.59, observed: 0.55, deviation: 0.04 }, final).verdict, "too_much");
    // A real step is fine; no visible step at all is too little.
    assert.equal(holdToFinal({ verdict: "ok", planned: 0.31, observed: 0.24, deviation: 0.07 }, final).verdict, "ok");
    assert.equal(holdToFinal({ verdict: "ok", planned: 0.59, observed: 0.4, deviation: 0.19 }, final).verdict, "ok");
    assert.equal(holdToFinal({ verdict: "ok", planned: 0.31, observed: 0.03, deviation: 0.28 }, final).verdict, "too_little");
    // Closer to its step ranks better among kept attempts.
    const near = holdToFinal({ verdict: "ok", planned: 0.31, observed: 0.22, deviation: 0 }, final);
    const far = holdToFinal({ verdict: "ok", planned: 0.31, observed: 0.3, deviation: 0 }, final);
    assert.ok(near.deviation < far.deviation);
  });

  it("keeps a middle day that is still clearly short of Day 90, even a little past its step", () => {
    // A face-only timeline: Day 90 showed 0.62; Day 30 (target 0.2) faded 0.36, Day 60 0.46.
    const final = { planned: 0.76, observed: 0.62 };
    assert.equal(holdToFinal({ verdict: "ok", planned: 0.25, observed: 0.36, deviation: 0.11 }, final).verdict, "ok");
    // Closer to Day 90 than to its own step is still too much.
    assert.equal(holdToFinal({ verdict: "ok", planned: 0.25, observed: 0.45, deviation: 0.2 }, final).verdict, "too_much");
  });

  it("tells a middle day how far along it is on the way to Day 90", () => {
    const share = shareOfFinal(concretePlan.days[30], concretePlan.days[90]);
    assert.ok(share !== null && share > 0 && share < 1);
    assert.match(editPrompt(concretePlan.days[30], false, null, true, share), new RegExp(`about ${Math.round(share! * 100)}% of the way`));
    assert.equal(shareOfFinal(concretePlan.days[90], concretePlan.days[90]), 1);
  });

  it("reports nothing to measure without targets", () => {
    assert.equal(evaluateChange(plan.days[90], parseFrameCheck(base)!).verdict, "unmeasured");
  });
});

describe("skinProfileInput", () => {
  it("fences the user's text and caps its length", () => {
    const input = skinProfileInput("x".repeat(5000), ["acne"]);
    assert.match(input, /<<<\n/);
    assert.ok(input.length < 1200);
  });
});

describe("personalized Day 0", () => {
  const profile = parseProfileConcerns([
    { concern: "acne", severity: "moderate", score: 55, areas: ["cheeks"], visual: "small red bumps" },
    { concern: "excess_oil", severity: "mild", score: 30, areas: [], visual: null },
  ])!;

  it("asks for each concern in its areas, at its severity, with a count for countable ones", () => {
    const prompt = dayZeroPrompt(profile, null);
    assert.match(prompt, /small red bumps\) on the cheeks: moderate: clearly visible at a glance; about 8 to 14 in total/);
    // No areas named: the concern's usual areas.
    assert.match(prompt, /oily shine and greasy highlights on the T-zone \(forehead, nose and chin\): mild/);
    assert.match(prompt, /same person/);
    assert.doesNotMatch(prompt, /Important:/);
    assert.match(dayZeroPrompt(profile, "too_subtle"), /too faint/);
  });

  it("on a face-only input, says it is the bare face and keeps its light for the way back", () => {
    const prompt = dayZeroPrompt(profile, null, true);
    assert.match(prompt, /^Edit this face so/);
    assert.match(prompt, /tight crop of one face/);
    assert.match(prompt, /do not lighten, darken, warm or cool the face/);
    assert.match(prompt, /small red bumps\) on the cheeks/);
    assert.doesNotMatch(dayZeroPrompt(profile, null), /tight crop/);
  });

  it("is ok only when the person is kept and every concern shows at its severity", () => {
    const check = (acne: number, oil: number, samePerson = true) =>
      parseDayZeroCheck({
        same_person: samePerson,
        composition_preserved: true,
        skin_tone_preserved: true,
        realistic_texture: true,
        concerns: [
          { concern: "acne", visibility: acne },
          { concern: "excess_oil", visibility: oil },
        ],
        issues: [],
      })!;
    assert.deepEqual(evaluateDayZero(profile, check(40, 20)), { identityOk: true, coverage: 1, verdict: "ok" });
    // Moderate acne needs at least 30.
    assert.deepEqual(evaluateDayZero(profile, check(20, 20)), { identityOk: true, coverage: 0.5, verdict: "too_subtle" });
    assert.equal(evaluateDayZero(profile, check(40, 20, false)).identityOk, false);
    assert.equal(parseDayZeroCheck({ same_person: "yes" }), null);
  });

  it("doesn't reject a face for the texture the original photo already has", () => {
    // Seen live: a freckled face model's own fine texture was rated "artificial", rejecting every edit.
    const base = { same_person: true, composition_preserved: true, skin_tone_preserved: true, concerns: [{ concern: "acne", visibility: 50 }, { concern: "excess_oil", visibility: 30 }], issues: [] };
    assert.equal(evaluateDayZero(profile, parseDayZeroCheck({ ...base, realistic_texture: false })!).identityOk, true);
    assert.equal(evaluateDayZero(profile, parseDayZeroCheck({ ...base, realistic_texture: true, skin_tone_preserved: false })!).identityOk, false);
  });

  it("keeps natural freckles and moles", () => {
    assert.match(dayZeroPrompt(profile, null), /freckles, moles and beauty marks are part of the person/);
  });
});
