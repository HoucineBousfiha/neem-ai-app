import type { TFunction } from "i18next";

import { allowanceWhen } from "@/components/profile/simulation-allowance-meter";
import { ApiError } from "@/lib/api";
import { alerts } from "@/lib/alerts";

const MESSAGES = {
  no_concerns_found: "simulationFlow.errors.noConcerns",
  ai_unavailable: "simulationFlow.errors.aiUnavailable",
  ai_not_configured: "simulationFlow.errors.aiUnavailable",
  ai_refused: "simulationFlow.errors.aiRefused",
  upload_failed: "simulationFlow.errors.upload",
  invalid_upload: "simulationFlow.errors.upload",
  analysis_failed: "simulationFlow.errors.analysis",
  locked: "simulationFlow.errors.profileLocked",
  simulation_in_progress: "simulationFlow.errors.inProgress",
  daily_limit: "simulationFlow.errors.dailyLimit",
  attempt_limit: "simulationFlow.errors.attemptLimit",
  read_limit: "simulationFlow.errors.readLimit",
  ai_paused: "simulationFlow.errors.aiPaused",
  product_not_usable: "simulationFlow.errors.productNotUsable",
  no_face_model: "simulationFlow.errors.noFaceModel",
} as const;

/** The message key for an API error from the simulation flow (network errors included). */
export function flowErrorMessage(err: unknown) {
  const code = err instanceof ApiError ? err.code : null;
  if (code && code in MESSAGES) return MESSAGES[code as keyof typeof MESSAGES];
  // fetch() rejects with a TypeError when there is no connection.
  if (err instanceof TypeError) return "simulationFlow.errors.network";
  return "simulationFlow.errors.generic";
}

// Limits that say when the next slot frees up.
const MESSAGES_AT = {
  daily_limit: "simulationFlow.errors.dailyLimitAt",
  read_limit: "simulationFlow.errors.readLimitAt",
} as const;

/** What went wrong, in the app language; a limit says when to try again when the server knows. */
export function flowErrorText(t: TFunction, err: unknown) {
  const code = err instanceof ApiError ? err.code : null;
  const nextAt = code && code in MESSAGES_AT ? (err as ApiError).details.nextAt : null;
  return typeof nextAt === "string"
    ? t(MESSAGES_AT[code as keyof typeof MESSAGES_AT], { when: allowanceWhen(t, nextAt) })
    : t(flowErrorMessage(err));
}

/** No use trying again at once: a limit for the next hours, or the AI is switched off for now. */
export const isTryLater = (err: unknown) => err instanceof ApiError && !!err.code && (err.code in MESSAGES_AT || err.code === "ai_paused");

/** Shows what went wrong, in the app language; the screen stays as it was so the user can try again. */
export function alertFlowError(t: TFunction, err: unknown, area: string) {
  if (!(err instanceof ApiError) || err.status >= 500) console.warn(`Simulation flow (${area}) failed:`, err);
  const paused = err instanceof ApiError && err.code === "ai_paused";
  (paused ? alerts.warning : alerts.error)({ id: "simulation-flow", title: t(paused ? "simulationFlow.errors.pausedTitle" : "simulationFlow.errors.title"), message: flowErrorText(t, err) });
}
