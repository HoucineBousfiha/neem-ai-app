import { cron } from "inngest";

import { reportServerError } from "@/lib/server/sentry";
import { notifySimulationOutcome } from "@/lib/server/simulation-notifications";
import { endStalledFaces, endStalledSimulation, findStalledSimulations } from "@/lib/server/stalled-runs";

import { inngest, simulationStalled } from "../client";

/**
 * Every 5 minutes: simulations and personalized faces with no progress for 15 minutes are ended as
 * failed (see stalled-runs.ts), so the user can retry or start another. A run of that simulation
 * that is somehow still alive is cancelled, so it can't race the user's Retry. Each one ended is
 * reported to Sentry: it means a run was lost and is worth a look.
 */
export const recoverStalledRuns = inngest.createFunction(
  {
    id: "recover-stalled-runs",
    triggers: [cron("*/5 * * * *")],
    concurrency: { limit: 1 },
  },
  async ({ step }) => {
    const stalled = await step.run("find-simulations", () => findStalledSimulations());
    let ended = 0;
    for (const sim of stalled) {
      const done = await step.run(`end-${sim.id}`, () => endStalledSimulation(sim.id));
      if (!done) continue;
      ended++;
      await step.sendEvent(`cancel-${sim.id}`, simulationStalled.create({ simulationId: sim.id }));
      // "Notify me" was on: tell them it couldn't finish (the push opens it on Retry).
      await step.run(`notify-${sim.id}`, () => notifySimulationOutcome(sim.id));
      await step.run(`report-${sim.id}`, () =>
        reportServerError(new Error("Simulation stalled: ended as failed"), {
          area: "simulation",
          userId: sim.userId,
          extra: { simulationId: sim.id, status: sim.status },
        }),
      );
    }
    const faces = await step.run("end-faces", () => endStalledFaces());
    return { simulations: ended, faces };
  },
);
