import type { ImageSource } from "expo-image";

import { faceGeometry, type FaceGeometry } from "@/components/simulation/compare-viewer";
import { remoteImages } from "@/lib/remote-images";
import type { SimulationDto } from "@/lib/simulation-client";

// Used only if a face model has no measured framing (seeded faces always do): a centered portrait.
const DEFAULT_GEOMETRY: FaceGeometry = { aspect: 1438 / 1094, top: 0.04, chin: 0.78, background: "#EAE3D6" };

export function simulationGeometry(simulation: SimulationDto): FaceGeometry {
  return simulation.faceModel.framing ? faceGeometry(simulation.faceModel.framing) : DEFAULT_GEOMETRY;
}

/**
 * The four frames' image sources, Day 0 → Day 90. Day 0 is the user's personalized face (a signed
 * URL), or the face model's own public photo (served by ImageKit at `width`) when it wasn't
 * personalized; the generated days are signed URLs, null until generated. Signed URLs change
 * daily, so they are cached under a stable key instead.
 */
export function frameSources(simulation: SimulationDto, kind: "full" | "thumb", width: number): (ImageSource | null)[] {
  return simulation.frames.map((frame) => {
    // The face model's own public photo (Day 0 when not personalized, and days that copy it).
    if (frame.imagePath) return { uri: remoteImages.faceModel(frame.imagePath, width) };
    const uri = kind === "full" ? frame.url : frame.thumbUrl;
    return uri ? { uri, cacheKey: `simulation-${simulation.id}-day${frame.day}-${kind}` } : null;
  });
}

/** Which frames are locked behind Neem Plus (the free simulation's Day 30 and 60), Day 0 → Day 90. */
export const lockedFrames = (simulation: SimulationDto) => simulation.frames.map((frame) => frame.status === "locked");

/**
 * The summary line for a day: the simulation's own, when it was written in the app's current
 * language; otherwise null, and the screen shows the app's neutral line in the current language.
 */
export function summaryFor(simulation: SimulationDto, day: 0 | 30 | 60 | 90, language: string) {
  if (simulation.locale !== language) return null;
  const line = simulation.summaries?.[`day${day}`];
  // The day is already labelled beside the line: drop a leading "Day 90:" / "Jour 90 :" / "اليوم 90:".
  return line ? line.replace(new RegExp(`^[^\\d:：]{0,12}${day}\\s*[:：.\\-–—]\\s*`), "").trim() || line : null;
}
