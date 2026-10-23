// Shared by the app and the server: no app-only imports (the server's tests run it in plain Node).
//
// The "your simulation is ready" push: its data and, on Android, its notification channel.

/** Android notification channel for "your simulation is ready" (apart from routine reminders). */
export const SIMULATION_READY_CHANNEL = "simulation-ready";

/**
 * What the push carries besides its text: which simulation to open when it's tapped. `failed: "1"`
 * when it couldn't finish (the simulation then opens on its Retry); FCM data values are strings.
 */
export type SimulationReadyData = { type: "simulation-ready"; simulationId: string; failed?: "1" };

export function isSimulationReadyData(data: unknown): data is SimulationReadyData {
  const value = data as Partial<SimulationReadyData> | null;
  return value?.type === "simulation-ready" && typeof value.simulationId === "string" && value.simulationId.length > 0;
}
