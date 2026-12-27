import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ApiError, useApi } from "@/lib/api";
import { useMedicalDisclaimer } from "@/lib/medical-disclaimer";
import { isActive, listSimulations, startSimulation, useImageWidths } from "@/lib/simulation-client";
import { flowPath } from "@/lib/simulation-flow";

import { alertFlowError } from "./flow-errors";
import { MedicalDisclaimerSheet } from "./medical-disclaimer-sheet";

type Input = Parameters<typeof startSimulation>[1];

/**
 * Starts a simulation from any of the flow's screens: the one-time "not medical advice"
 * acknowledgement first (draw `sheet` last on the screen), then the preparing step, or the result
 * itself when this very simulation was made before.
 */
export function useStartSimulationRun() {
  const { t } = useTranslation();
  const api = useApi();
  const widths = useImageWidths();
  const disclaimer = useMedicalDisclaimer();
  const [asking, setAsking] = useState<Input | null>(null);
  const [starting, setStarting] = useState(false);

  const run = async (input: Input) => {
    setStarting(true);
    try {
      const simulation = await startSimulation(api, input, widths);
      router.push({ pathname: flowPath(simulation.status === "completed" ? "simulation" : "preparing"), params: { simulationId: simulation.id } });
    } catch (err) {
      // One simulation at a time: on to the one already running.
      const open = err instanceof ApiError && err.code === "simulation_in_progress" ? (await listSimulations(api, "open", widths).catch(() => []))[0] : undefined;
      if (open && isActive(open.status)) router.push({ pathname: flowPath("preparing"), params: { simulationId: open.id } });
      else alertFlowError(t, err, "start-simulation");
    } finally {
      setStarting(false);
    }
  };

  const start = (input: Input) => {
    if (starting) return;
    if (disclaimer.needed) setAsking(input);
    else void run(input);
  };

  const sheet = asking && (
    <MedicalDisclaimerSheet
      onClose={() => setAsking(null)}
      onAccept={() => {
        setAsking(null);
        disclaimer.accept();
        void run(asking);
      }}
    />
  );
  return { start, starting, sheet };
}
