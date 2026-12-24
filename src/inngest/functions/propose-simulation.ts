import { proposeSimulationFlag } from "@/lib/server/marketplace/simulation-proposal";

import { inngest, productProposalRequested } from "../client";

/**
 * A shop added a product: the AI reads its name, category and ingredients and proposes whether a
 * simulation can show its effect (PLAN.md 7.2). Only a proposal: an admin decides. If the AI can't
 * answer, the category's guess made at creation stands.
 */
export const proposeSimulation = inngest.createFunction(
  { id: "propose-simulation", triggers: [productProposalRequested], retries: 2 },
  async ({ event, step }) => {
    const proposal = await step.run("propose", () => proposeSimulationFlag(event.data.productId));
    return { proposal };
  },
);
