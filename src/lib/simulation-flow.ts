/**
 * The steps of a simulation, the same for everyone (PLAN.md 7.15). A product that says what it is
 * for goes scan → analysis → focus → preparing; one that doesn't goes through describing the skin.
 */
export const FLOW_PATHS = {
  // The camera; it sends the photo back into this flow.
  scan: "/scan-product",
  analysis: "/simulate/product-analysis",
  /** "How much of it do you have?": the few questions about what the product is for. */
  focus: "/simulate/focus",
  describe: "/simulate/describe-skin",
  profile: "/simulate/skin-profile",
  relevance: "/simulate/relevance",
  preparing: "/simulate/preparing",
  simulation: "/simulate/simulation",
  summary: "/simulate/timeline-summary",
} as const;

export type FlowStep = keyof typeof FLOW_PATHS;

export const flowPath = <S extends FlowStep>(step: S) => FLOW_PATHS[step];
