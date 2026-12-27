import { RetryAfterError } from "inngest";

import { runDayZero } from "@/lib/server/frame-runner";
import { ProviderError } from "@/lib/server/openai";
import { warmInventory } from "@/lib/server/simulations";
import {
  checkPersonalized,
  claimPersonalizedFace,
  failPersonalizedFace,
  findPersonalizedFace,
  fromAnswers,
  generatePersonalizedAttempt,
  PERSONALIZE_ATTEMPTS,
  settlePersonalizedFace,
} from "@/lib/server/personalized-faces";

import { cancelOnUserDeletion, inngest, personalizedFaceRequested } from "../client";

/**
 * Shows a skin profile on the face model: the face photo edited with the profile's concerns,
 * checked for the same person and the described concerns, with one corrected try if they're too
 * faint. Runs wait a moment and then go one per user at a time, so with quick severity changes
 * only the state the user lands on is paid for.
 */
export const personalizeFace = inngest.createFunction(
  {
    id: "personalize-face",
    triggers: [personalizedFaceRequested],
    cancelOn: cancelOnUserDeletion,
    retries: 2,
    concurrency: [{ key: "event.data.userId", limit: 1 }],
    onFailure: async ({ event, step }) => {
      await step.run("mark-failed", () => failPersonalizedFace(event.data.event.data.faceId, "pipeline_failed"));
    },
  },
  async ({ event, step }) => {
    const { faceId, profileId, settle } = event.data;
    // After a profile edit only: a moment for quick severity changes to settle, so a state the user
    // already moved past is skipped unpaid. A new profile starts at once. (A sleeping run doesn't
    // hold the per-user slot.)
    if (settle) await step.sleep("let-edits-settle", "3s");
    const current = await step.run("claim", () => claimPersonalizedFace(faceId, profileId));
    if (!current) return { faceId, skipped: true };

    const outcome = await runDayZero(
      {
        generate: (attempt, correction) =>
          step.run(`generate-${attempt}`, () =>
            generatePersonalizedAttempt(faceId, attempt, correction).catch((err) => {
              if (err instanceof ProviderError && err.code === "rate_limited") {
                throw new RetryAfterError(err.message, (err.retryAfterSeconds ?? 20) * 1000);
              }
              throw err;
            }),
          ),
        check: (imagePath, attempt) => step.run(`check-${attempt}`, () => checkPersonalized(faceId, imagePath)),
        settle: async (imagePath, check) => {
          await step.run("settle", () => settlePersonalizedFace(faceId, imagePath, check));
        },
      },
      PERSONALIZE_ATTEMPTS,
    );
    // The simulation plans from this face: read what it shows now, while the user scans the product.
    if (outcome === "personalized") {
      await step.run("warm-inventory", async () => {
        const face = await findPersonalizedFace(faceId);
        if (face?.status === "ready" && face.imagePath && !(await fromAnswers(profileId))) await warmInventory(face.imagePath, face.referenceImagePath);
      });
    }
    return { faceId, outcome };
  },
);
