/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Checkpoint, CheckpointDraft } from "./free-flow-checkpoint.ts";
import { type ResumeSimulation, resumeTarget } from "./free-flow-resume.ts";

const draft = (patch: Partial<CheckpointDraft> = {}): CheckpointDraft => ({
  description: "",
  concerns: [],
  profile: null,
  productPhoto: null,
  scan: null,
  ...patch,
});
const at = (step: Checkpoint["step"], params: Checkpoint["params"] = {}, d: CheckpointDraft | null = null): Checkpoint => ({ step, params, draft: d });
const none = { open: null, saved: null } as const;
const sim = (patch: Partial<ResumeSimulation> = {}): ResumeSimulation => ({ id: "s1", status: "completed", canSave: true, ...patch });
const photo = { uri: "file:///cache/p.jpg", width: 1000, height: 1300, source: "camera" as const };

describe("resuming the free simulation", () => {
  it("opens step 1 when there is nothing to come back to", () => {
    assert.equal(resumeTarget({ ...none, checkpoint: at(null) }), "profile");
  });

  it("follows the server once a simulation exists: the wait while it is made", () => {
    const open = sim({ status: "generating", canSave: false });
    assert.deepEqual(resumeTarget({ open, saved: null, checkpoint: at("relevance", { scanId: "x", profileId: "p" }) }), {
      step: "preparing",
      params: { simulationId: "s1" },
    });
  });

  it("reopens the result step the user was on, for that simulation only", () => {
    const saved = sim();
    assert.deepEqual(resumeTarget({ open: null, saved, checkpoint: at("timeline-summary", { simulationId: "s1" }) }), {
      step: "timeline-summary",
      params: { simulationId: "s1" },
    });
    assert.deepEqual(resumeTarget({ open: null, saved, checkpoint: at("routine-setup", { simulationId: "s1" }) }), {
      step: "routine-setup",
      params: { simulationId: "s1" },
    });
    // Closed before seeing it (or another simulation's checkpoint): the result itself first.
    assert.deepEqual(resumeTarget({ open: null, saved, checkpoint: at("preparing", { simulationId: "s1" }) }), {
      step: "simulation",
      params: { simulationId: "s1" },
    });
    assert.deepEqual(resumeTarget({ open: null, saved, checkpoint: at("timeline-summary", { simulationId: "other" }) }), {
      step: "simulation",
      params: { simulationId: "s1" },
    });
  });

  it("keeps a result step while Neem Plus makes the unlocked days", () => {
    const open = sim({ status: "generating", canSave: true });
    assert.deepEqual(resumeTarget({ open, saved: null, checkpoint: at("timeline-summary", { simulationId: "s1" }) }), {
      step: "timeline-summary",
      params: { simulationId: "s1" },
    });
  });

  it("takes a failed run back to its retry, and forgets one that is gone", () => {
    const checkpoint = at("preparing", { simulationId: "s1" });
    assert.deepEqual(resumeTarget({ ...none, checkpointSimulation: sim({ status: "failed", canSave: false }), checkpoint }), {
      step: "preparing",
      params: { simulationId: "s1" },
    });
    assert.equal(resumeTarget({ ...none, checkpointSimulation: null, checkpoint }), "profile");
  });

  it("reopens as it was when the server can't be asked", () => {
    assert.deepEqual(resumeTarget({ open: undefined, saved: undefined, checkpoint: at("simulation", { simulationId: "s1" }) }), {
      step: "simulation",
      params: { simulationId: "s1" },
    });
  });

  it("reopens the relevance of the scanned product", () => {
    assert.deepEqual(resumeTarget({ ...none, checkpoint: at("relevance", { scanId: "x", profileId: "p" }) }), {
      step: "relevance",
      params: { scanId: "x", profileId: "p" },
    });
  });

  it("reopens the relevance of a listing being simulated, made again under the same request if needed", () => {
    const listing = { slug: "cicaplast", requestId: "r1", scanId: null };
    assert.deepEqual(resumeTarget({ ...none, checkpoint: at("relevance", { profileId: "p" }, draft({ listing })) }), {
      step: "relevance",
      params: { profileId: "p" },
    });
    assert.deepEqual(resumeTarget({ ...none, checkpoint: at("relevance", { profileId: "p" }, draft({ listing: { ...listing, scanId: "x" } })) }), {
      step: "relevance",
      params: { scanId: "x", profileId: "p" },
    });
  });

  it("reads a photo that was still being read again, under the same request", () => {
    const d = draft({ profile: { id: "p", inputKey: "k" }, productPhoto: photo, scan: { photoUri: photo.uri, requestId: "r", scanId: null } });
    assert.deepEqual(resumeTarget({ ...none, checkpoint: at("product-analysis", {}, d) }), { step: "product-analysis", params: { profileId: "p" } });
    // Already read: straight to its results.
    const read = draft({ ...d, scan: { ...d.scan!, scanId: "x" } });
    assert.deepEqual(resumeTarget({ ...none, checkpoint: at("product-analysis", {}, read) }), {
      step: "product-analysis",
      params: { scanId: "x", profileId: "p" },
    });
  });

  it("asks for the photo again when the system cleared it", () => {
    const d = draft({ profile: { id: "p", inputKey: "k" } });
    assert.deepEqual(resumeTarget({ ...none, checkpoint: at("product-analysis", {}, d) }), { step: "scan-product", params: { profileId: "p" } });
  });

  it("reopens the profile once read, or the description (as typed) while it was being read", () => {
    assert.deepEqual(resumeTarget({ ...none, checkpoint: at("skin-profile", {}, draft({ profile: { id: "p", inputKey: "k" } })) }), {
      step: "skin-profile",
      params: { profileId: "p" },
    });
    assert.deepEqual(resumeTarget({ ...none, checkpoint: at("skin-profile", {}, draft({ description: "oily T-zone" })) }), {
      step: "describe-skin",
      params: {},
    });
    assert.equal(resumeTarget({ ...none, checkpoint: at("skin-profile", {}, draft()) }), "profile");
  });

  it("reopens the description being typed", () => {
    assert.deepEqual(resumeTarget({ ...none, checkpoint: at("describe-skin", {}, draft({ description: "dry cheeks" })) }), {
      step: "describe-skin",
      params: {},
    });
  });
});
