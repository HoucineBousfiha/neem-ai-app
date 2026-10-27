// Server-only, pure: the per-frame orchestration of the simulation pipeline, with the side effects
// (paid generation, frame check, database writes) passed in. The Inngest function wraps each one
// in a durable step; the tests pass mocks.

/** Why a frame is generated again (mirrors simulation-prompts' Correction). */
export type Correction = "identity" | "too_little" | "too_much";

export type GenerateOutcome = { ok: true; imagePath: string; usage: unknown } | { ok: false; code: string };
export type CheckOutcome = {
  /** Same person, framing and skin tone as Day 0. */
  identityOk: boolean;
  /** How the measured change compares with the plan ("unmeasured" when nothing could be measured). */
  verdict: "ok" | "too_little" | "too_much" | "unmeasured";
  /** Distance from the planned change (0 = exactly as planned). */
  deviation: number;
  /**
   * The skin looks at least a little better than Day 0 (false: unchanged or worse). A frame that
   * isn't better is never shown, however close to the plan it came. Undefined counts as better.
   */
  improved?: boolean;
  check: Record<string, unknown>;
};

export type FrameDeps = {
  /** One paid edit of the Day 0 reference with this day's plan; `correction` says what the last try got wrong. */
  generate: (attempt: number, correction: Correction | null) => Promise<GenerateOutcome>;
  check: (imagePath: string, attempt: number) => Promise<CheckOutcome>;
  complete: (imagePath: string, check: Record<string, unknown>, usage: unknown) => Promise<void>;
  fail: (code: string, check?: Record<string, unknown>, attempt?: number) => Promise<void>;
};

export type FrameResult = "completed" | "failed";

type Candidate = { imagePath: string; usage: unknown; check: Record<string, unknown>; deviation: number };

/**
 * Generates one frame with at most `attemptsPerRun` paid generations:
 * - a frame that keeps the person and shows the planned change is stored at once;
 * - otherwise it is generated again with a correction (lost identity, too little, too much);
 * - when no attempt hit the plan, the one that kept the person, looks better than Day 0 and came
 *   closest to the plan is stored (marked off-target), rather than throwing paid images away;
 * - a frame that lost the person every time, or never looked better than Day 0, fails (a result
 *   that shows no improvement, or looks worse, is never shown). Thrown errors (a step out of retries) keep the
 *   best attempt so far if there is one, and fail the frame otherwise, so the other days carry on.
 */
export async function runFrame(deps: FrameDeps, attemptsPerRun: number): Promise<FrameResult> {
  const candidates: Candidate[] = [];
  // Only attempts that look better than Day 0 can be kept.
  let unimproved = 0;
  const keepBest = async () => {
    const best = candidates.reduce((a, b) => (b.deviation < a.deviation ? b : a));
    await deps.complete(best.imagePath, { ...best.check, accepted_off_target: true }, best.usage);
    return "completed" as const;
  };
  const giveUp = async (code: string, attempt?: number) => {
    await deps.fail(unimproved > 0 ? "no_visible_change" : code, undefined, attempt);
    return "failed" as const;
  };

  try {
    let correction: Correction | null = null;
    for (let attempt = 1; attempt <= attemptsPerRun; attempt++) {
      const outcome = await deps.generate(attempt, correction);
      if (!outcome.ok) {
        if (candidates.length > 0) return await keepBest();
        return await giveUp(outcome.code, attempt);
      }
      const verdict = await deps.check(outcome.imagePath, attempt);
      if (verdict.identityOk && (verdict.verdict === "ok" || verdict.verdict === "unmeasured")) {
        await deps.complete(outcome.imagePath, verdict.check, outcome.usage);
        return "completed";
      }
      if (verdict.identityOk) {
        if (verdict.improved === false) unimproved++;
        else candidates.push({ imagePath: outcome.imagePath, usage: outcome.usage, check: verdict.check, deviation: verdict.deviation });
        correction = verdict.verdict === "too_much" ? "too_much" : "too_little";
      } else {
        correction = "identity";
      }
    }
    if (candidates.length > 0) return await keepBest();
    return await giveUp("identity_check_failed", attemptsPerRun);
  } catch (err) {
    console.error("Simulation frame failed:", err instanceof Error ? err.message : err);
    if (candidates.length > 0) return await keepBest();
    return await giveUp("provider_unavailable");
  }
}

// ---- Day 0 -------------------------------------------------------------------------------------------

export type DayZeroDeps = {
  /** One paid edit of the face model with the user's skin profile. */
  generate: (attempt: number, correction: "identity" | "too_subtle" | null) => Promise<GenerateOutcome>;
  check: (imagePath: string, attempt: number) => Promise<{ identityOk: boolean; coverage: number; check: Record<string, unknown> }>;
  /** Stores the Day 0 image; null keeps the face model's own photo as Day 0. */
  settle: (imagePath: string | null, check: Record<string, unknown>) => Promise<void>;
};

/**
 * Share of the profile's concerns a Day 0 must show to be kept without another edit: one faint
 * concern out of four or more doesn't pay for a second ~40 s edit. Measured on face-only runs:
 * the retry for one faint concern (dryness 10 of 15, dullness 20 of 30) came back no better or
 * still faint, and doubled the wait.
 */
export const DAY_ZERO_ENOUGH = 0.75;

/**
 * Makes the user's Day 0 with at most `attempts` paid edits: the first one that keeps the person
 * and shows enough of the concerns (DAY_ZERO_ENOUGH) is used; otherwise it is made again with a
 * correction, and the attempt that kept the person and showed the most is used. If none kept the person, or the provider is
 * down, Day 0 stays the face model's own photo, so the simulation still runs.
 */
export async function runDayZero(deps: DayZeroDeps, attempts: number): Promise<"personalized" | "original"> {
  let best: { imagePath: string; coverage: number; check: Record<string, unknown> } | null = null;
  const settleBest = async () => {
    if (best) {
      await deps.settle(best.imagePath, best.check);
      return "personalized" as const;
    }
    await deps.settle(null, { fallback: "no_usable_edit" });
    return "original" as const;
  };
  try {
    let correction: "identity" | "too_subtle" | null = null;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      const outcome = await deps.generate(attempt, correction);
      if (!outcome.ok) break;
      const verdict = await deps.check(outcome.imagePath, attempt);
      if (!verdict.identityOk) {
        correction = "identity";
        continue;
      }
      if (!best || verdict.coverage > best.coverage) best = { imagePath: outcome.imagePath, coverage: verdict.coverage, check: verdict.check };
      if (verdict.coverage >= DAY_ZERO_ENOUGH) break;
      correction = "too_subtle";
    }
  } catch (err) {
    console.error("Day 0 edit failed:", err instanceof Error ? err.message : err);
  }
  return settleBest();
}
