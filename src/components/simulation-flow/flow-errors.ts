import type { TFunction } from "i18next";
import { Alert } from "react-native";

import { ApiError } from "@/lib/api";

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
  monthly_limit: "simulationFlow.errors.monthlyLimit",
  attempt_limit: "simulationFlow.errors.attemptLimit",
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

/** Shows what went wrong, in the app language; the screen stays as it was so the user can try again. */
export function alertFlowError(t: TFunction, err: unknown, area: string) {
  if (!(err instanceof ApiError) || err.status >= 500) console.warn(`Simulation flow (${area}) failed:`, err);
  Alert.alert(t("simulationFlow.errors.title"), t(flowErrorMessage(err)), [{ text: t("simulation.ok") }]);
}
