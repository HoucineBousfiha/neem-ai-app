// Shared, pure: no app-only imports (the tests run it in plain Node).
import type { Checkpoint, CheckpointDraft, CheckpointStep } from "./free-flow-checkpoint.ts";

/** What resuming needs to know about a simulation. */
export type ResumeSimulation = { id: string; status: "queued" | "planning" | "generating" | "completed" | "failed"; canSave: boolean };

export type ResumeInput = {
  /** The simulation in progress, from the server; undefined when the server couldn't be asked. */
  open: ResumeSimulation | null | undefined;
  /** The finished simulation (in History), from the server; undefined when it couldn't be asked. */
  saved: ResumeSimulation | null | undefined;
  /**
   * The checkpoint's own simulation, looked up when it is neither of those (a failed run):
   * undefined when not looked up or unknown, null when it no longer exists.
   */
  checkpointSimulation?: ResumeSimulation | null;
  checkpoint: Checkpoint;
};

export type ResumeTarget = { step: CheckpointStep; params: Record<string, string> };

/** Steps that show a simulation's result: the checkpoint says which of them the user was on. */
const RESULT_STEPS: readonly CheckpointStep[] = ["simulation", "timeline-summary", "routine-setup"];
const SIMULATION_STEPS: readonly CheckpointStep[] = ["preparing", ...RESULT_STEPS];

const hasInput = (draft: CheckpointDraft | null) => !!draft && (draft.description.trim().length > 0 || draft.concerns.length > 0);

/** A simulation's screen: the wait until its result exists, then the result step the user was on. */
function forSimulation(sim: ResumeSimulation, checkpoint: Checkpoint): ResumeTarget {
  const params = { simulationId: sim.id };
  // Still being made, or failed before its result (the preparing screen offers the retry).
  if (!sim.canSave) return { step: "preparing", params };
  const step = checkpoint.step;
  if (step && checkpoint.params.simulationId === sim.id && RESULT_STEPS.includes(step)) return { step, params };
  return { step: "simulation", params };
}

/**
 * Where the free simulation reopens after the app was closed. The server decides once a
 * simulation exists (it holds the truth: running, finished, failed); before that the checkpoint
 * says which step the user was on, and each step reopens only with what it needs (a scan, a
 * profile, a photo still on the device), else the nearest earlier step that has it. "profile":
 * nothing to reopen from the checkpoint; the caller falls back to the user's latest skin profile.
 */
export function resumeTarget({ open, saved, checkpointSimulation, checkpoint }: ResumeInput): ResumeTarget | "profile" {
  const server = open ?? saved;
  if (server) return forSimulation(server, checkpoint);

  const { step, params, draft } = checkpoint;
  if (!step) return "profile";

  if (SIMULATION_STEPS.includes(step)) {
    const id = params.simulationId;
    if (checkpointSimulation) return forSimulation(checkpointSimulation, checkpoint);
    // Gone (or never had an id): what came before it is all there is to go on.
    if (!id || checkpointSimulation === null) return "profile";
    // The server couldn't be asked: reopen as it was; the screen loads the simulation itself.
    return { step, params: { simulationId: id } };
  }

  const profileId = params.profileId ?? draft?.profile?.id;
  const withProfile = (rest: Record<string, string>): Record<string, string> => (profileId ? { ...rest, profileId } : rest);
  const scan = (): ResumeTarget | "profile" => {
    // Simulating a listing: its relevance (the screen makes the scan again under the same request).
    const listing = draft?.listing;
    if (listing) return profileId ? { step: "relevance", params: listing.scanId ? { scanId: listing.scanId, profileId } : { profileId } } : "profile";
    const scanId = params.scanId ?? draft?.scan?.scanId ?? null;
    if (scanId) return { step: "product-analysis", params: withProfile({ scanId }) };
    // A photo taken but not read yet: read it again, under the same request (never read twice).
    if (draft?.productPhoto && draft.scan?.photoUri === draft.productPhoto.uri) return { step: "product-analysis", params: withProfile({}) };
    return profileId ? { step: "scan-product", params: { profileId } } : "profile";
  };

  switch (step) {
    case "relevance":
      return params.scanId && profileId ? { step, params: { scanId: params.scanId, profileId } } : scan();
    case "product-analysis":
      return scan();
    case "scan-product":
      return profileId ? { step, params: { profileId } } : "profile";
    case "skin-profile":
      if (profileId) return { step, params: { profileId } };
      // The description was still being read: back to it (as typed), to read it again.
      return hasInput(draft) ? { step: "describe-skin", params: {} } : "profile";
    case "describe-skin":
      return { step, params: {} };
    default:
      return "profile";
  }
}
