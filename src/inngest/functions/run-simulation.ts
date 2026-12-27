import { RetryAfterError } from "inngest";

import { type GeneratedDay } from "@/lib/simulation-plan";
import { runFrame } from "@/lib/server/frame-runner";
import { ProviderError, type Usage } from "@/lib/server/openai";
import { notifySimulationOutcome } from "@/lib/server/simulation-notifications";
import {
  ATTEMPTS_PER_RUN,
  blendFrame,
  checkFrame,
  copyTwinDay,
  copyTwinDayZero,
  completeFrame,
  failFrame,
  failSimulation,
  finalizeSimulation,
  findTwin,
  generateFrameAttempt,
  pipelineState,
  planSimulation,
  resolveDayZero,
  settleDayZero,
  settleUnchangedDays,
  writeSummaries,
} from "@/lib/server/simulations";

import { cancelOnUserDeletion, inngest, simulationRequested, simulationStalled } from "../client";

/** Checks for the personalized Day 0 (2 s apart, so a ready face is picked up quickly): about 4 minutes before going on without it. */
const DAY_ZERO_POLLS = 120;

/** Rate limits come back with a wait; everything else that is worth retrying is plain thrown. */
function rethrow(err: unknown): never {
  if (err instanceof ProviderError && err.code === "rate_limited") {
    throw new RetryAfterError(err.message, (err.retryAfterSeconds ?? 20) * 1000);
  }
  throw err;
}

/**
 * The simulation pipeline (Day 90 is made before Day 30 and 60, which follow it). First the user's Day 0: their personalized face (the face model's photo,
 * never modified, edited to show their confirmed skin profile; see personalize-face), usually made
 * already on the profile screen (if it can't be made, Day 0 is the face model's own photo). The plan is then built in code (from the
 * profile, the product's relevance and what Day 0 shows); Day 90 is generated as an edit of
 * Day 0 with its day's plan and measured against Day 0, then Day 30 and 60 are steps between Day 0
 * and Day 90 (blended, or generated when the two don't line up; a day whose plan changes nothing
 * shows Day 0 itself, unpaid). A frame that lost the person or missed
 * the planned change is generated once more with a correction; the attempt closest to the plan is
 * kept. Finished frames are kept on failure, so a retry only pays for what's missing.
 *
 * The free simulation makes Day 90 only: Day 30 and 60 are locked (part of Neem Plus). When the
 * user subscribes, another run of this function generates just those days.
 */
export const runSimulation = inngest.createFunction(
  {
    id: "run-simulation",
    triggers: [simulationRequested],
    // Also cancelled once recover-stalled-runs has ended the simulation, so a late run can't race a Retry.
    cancelOn: [...cancelOnUserDeletion, { event: simulationStalled, match: "data.simulationId" }],
    retries: 2,
    concurrency: [
      // One user's three frames run side by side (one simulation per user is enforced by the database)…
      { key: "event.data.userId", limit: 3 },
      // …and at most this many image steps run at once overall, well inside the provider's per-minute limit.
      // 5 is the Inngest plan's ceiling (a sync with more is refused); more users at once wait in the queue.
      { limit: 5 },
    ],
    onFailure: async ({ event, step }) => {
      await step.run("mark-failed", () => failSimulation(event.data.event.data.simulationId, "pipeline_failed"));
      // "Notify me" was on: tell them it couldn't finish, rather than leave them waiting.
      await step.run("notify-failed", () => notifySimulationOutcome(event.data.event.data.simulationId));
    },
  },
  async ({ event, step }) => {
    const { simulationId, run } = event.data;

    const state = await step.run("load", () => pipelineState(simulationId));
    if (!state) return { simulationId, skipped: true };

    // Someone already made this very simulation (same product, answers and model face): copied, not paid for again.
    let twin = state.dayZeroReady ? null : await step.run("find-twin", () => findTwin(simulationId));
    if (twin && !(await step.run("copy-day-0", () => copyTwinDayZero(simulationId, twin!)))) twin = null;

    if (!state.dayZeroReady && !twin) {
      // Usually ready already (made while the user was on the profile screen); otherwise wait for
      // it, briefly, then go on with the face photo itself.
      let settled = false;
      for (let i = 0; i < DAY_ZERO_POLLS && !settled; i++) {
        if (i > 0) await step.sleep(`day-0-wait-${i}`, "2s");
        settled = (await step.run(`day-0-${i}`, () => resolveDayZero(simulationId))) === "settled";
      }
      if (!settled) await step.run("day-0-timeout", () => settleDayZero(simulationId, null, { fallback: "timeout" }));
    }

    if (!state.planned) {
      await step.run("plan", () => planSimulation(simulationId).catch(rethrow));
    }

    // Each day is its own chain of durable steps; ids carry the run so a retry never reuses a step.
    const generateDay = (day: GeneratedDay) =>
      runFrame(
        {
          generate: (attempt, correction) =>
            step.run(`day-${day}-generate-${run}-${attempt}`, () =>
              generateFrameAttempt(simulationId, day, attempt, correction).catch(rethrow),
            ),
          check: (imagePath, attempt) => step.run(`day-${day}-check-${run}-${attempt}`, () => checkFrame(simulationId, day, imagePath)),
          complete: async (imagePath, check, usage) => {
            await step.run(`day-${day}-store-${run}`, () => completeFrame(simulationId, day, imagePath, check, usage as Usage));
          },
          fail: async (code, check, attempt) => {
            await step.run(`day-${day}-failed-${run}-${attempt ?? "error"}`, () => failFrame(simulationId, day, code, check));
          },
        },
        ATTEMPTS_PER_RUN,
      );

    // Days the plan leaves unchanged show Day 0 itself: no paid edit for them.
    const unchanged = await step.run("settle-unchanged-days", () => settleUnchangedDays(simulationId, state.pendingDays));
    const copied: GeneratedDay[] = [];
    if (twin) {
      for (const day of state.pendingDays) {
        if (!unchanged.includes(day) && (await step.run(`copy-day-${day}`, () => copyTwinDay(simulationId, twin!, day)))) copied.push(day);
      }
    }
    const toMake = state.pendingDays.filter((day) => !unchanged.includes(day) && !copied.includes(day));
    // Day 90 first: Day 30 and 60 are then steps between Day 0 and Day 90, so the timeline only
    // moves one way. Blended from the two when they line up (at once, unpaid: see frame-blend),
    // otherwise made from Day 0 and Day 90 together and held to their step by the frame check.
    const frames = async () => {
      if (toMake.includes(90)) await generateDay(90);
      await Promise.all(
        toMake
          .filter((day): day is 30 | 60 => day !== 90)
          .map(async (day) => {
            const made = await step.run(`day-${day}-blend-${run}`, () => blendFrame(simulationId, day));
            if (made === "generate") await generateDay(day);
          }),
      );
    };
    // The day summaries (text, for the summary screen) are written alongside, not before, the images.
    await Promise.all([step.run("summaries", () => writeSummaries(simulationId)), frames()]);

    const status = await step.run("finalize", () => finalizeSimulation(simulationId));
    // "Notify me when it's ready": the push goes out now, ready or couldn't finish (only if the user asked).
    await step.run("notify-ready", () => notifySimulationOutcome(simulationId));
    return { simulationId, status };
  },
);
