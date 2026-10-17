/**
 * The simulation steps run in two places: the free simulation (new accounts, `free-simulation/`)
 * and every later simulation (Neem Plus, `simulate/`, started from the Scan tab). The screens are
 * shared; this is where each flow's next step lives.
 */
export type Flow = "free" | "plus";

export const FLOW_PATHS = {
  free: {
    describe: "/free-simulation/describe-skin",
    profile: "/free-simulation/skin-profile",
    scan: "/free-simulation/scan-product",
    analysis: "/free-simulation/product-analysis",
    relevance: "/free-simulation/relevance",
    preparing: "/free-simulation/preparing",
    simulation: "/free-simulation/simulation",
    summary: "/free-simulation/timeline-summary",
  },
  plus: {
    describe: "/simulate/describe-skin",
    profile: "/simulate/skin-profile",
    // The Scan tab's camera; it sends the photo back into this flow.
    scan: "/scan-product",
    analysis: "/simulate/product-analysis",
    relevance: "/simulate/relevance",
    preparing: "/simulate/preparing",
    simulation: "/simulate/simulation",
    summary: "/simulate/timeline-summary",
  },
} as const;

export type FlowStep = keyof (typeof FLOW_PATHS)["free"];

export const flowPath = <S extends FlowStep>(flow: Flow, step: S) => FLOW_PATHS[flow][step];
