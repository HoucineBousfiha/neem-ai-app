import { randomUUID } from "expo-crypto";
import type { ImageSource } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import type { RoutineDto, RoutinesResponse } from "@/lib/server/routines";
import type { SimulationDto } from "@/lib/simulation-client";
import { ApiError, useApi } from "@/lib/api";
import { remoteImages } from "@/lib/remote-images";
import { sameData } from "@/lib/same-data";
import { requestWidgetRefresh } from "@/lib/widgets/refresh";
import {
  categoryUsagePlan,
  completionKey,
  type DateKey,
  type LabelDirections,
  type RoutineConfig,
  type RoutineStatus,
  type Slot,
  toDateKey,
} from "@/lib/routine-schedule";

export type Routine = RoutineDto;
export type RoutineRange = { from: DateKey; to: DateKey };

/** A product a routine can be set up for, as the setup screen shows it. */
export type RoutineProductInput = {
  /** The analyzed product in the catalog; null until product analysis exists. */
  productId: string | null;
  name: string;
  brand: string | null;
  /** Category code (e.g. "serum"), shown translated. */
  category: string | null;
  /** The product's usage plan: what "Follow product recommendations" schedules. */
  label: LabelDirections;
  /** ImageKit path, once the product photo is stored there. */
  imagePath: string | null;
  /** The user's own photo of the product (signed URL), when there is no public image. */
  photoUrl?: string | null;
  /** A routine saved from the placeholder product of early builds (see isLegacySample): the screen says so. */
  sample: boolean;
};

/**
 * The product of a simulation, for setting up its routine: the catalog product when the label was
 * verified, else the name as read (or typed), with the AI's usage plan (or its category's).
 */
export function simulationProduct(simulation: SimulationDto): RoutineProductInput {
  const { product } = simulation;
  return {
    productId: product.productId,
    name: product.name ?? product.brand ?? "",
    brand: product.name ? product.brand : null,
    category: product.category,
    label: product.usage ?? categoryUsagePlan(product.category),
    imagePath: null,
    sample: false,
  };
}

// Early builds, before product analysis, set routines up for a placeholder serum. No routine is made
// from it any more; these only recognize the ones already saved, so they keep their photo and say
// they're a sample. Every other routine is for a product the user scanned.
const LEGACY_SAMPLE = { name: "Niacinamide Serum", image: "neem/products/sample-niacinamide-serum-v1.jpg" };

/** A routine saved from the placeholder product of early builds (not a product the user scanned). */
export function isLegacySample(routine: Pick<Routine, "productId" | "productName" | "productBrand" | "productImagePath">) {
  return routine.productId === null && routine.productName === LEGACY_SAMPLE.name && routine.productBrand === null && !routine.productImagePath;
}

/**
 * The photo to show for a routine's product: its catalog image. The server keeps no image for
 * products it didn't verify (the user's own photo comes from productPhotoUrl instead); a legacy
 * sample routine shows the sample's photo.
 */
export function routineImagePath(routine: Routine) {
  if (routine.productImagePath) return routine.productImagePath;
  return isLegacySample(routine) ? LEGACY_SAMPLE.image : null;
}

/**
 * What to draw for a routine's product: its public image, else the user's own photo of it (a
 * signed URL that changes daily, cached under its stable file path), else nothing.
 */
export function routineImageSource(routine: Routine, width: number): ImageSource | null {
  const path = routineImagePath(routine);
  if (path) return { uri: remoteImages.product(path, width) };
  return routine.productPhotoUrl ? { uri: routine.productPhotoUrl, cacheKey: routine.productPhotoUrl.split("?")[0] } : null;
}

/** True when a routine already exists for the product (setting it up again edits that routine). */
export function routineForProduct(routines: Routine[], product: RoutineProductInput) {
  return routines.find((routine) =>
    product.productId
      ? routine.productId === product.productId
      : routine.productId === null && routine.productName === product.name && routine.productBrand === product.brand,
  );
}

/**
 * Whether the simulation's product is on the user's schedule already: null while that is being
 * checked (or when `enabled` is false), so the screen can offer "Done" instead of setting it up again.
 */
export function useHasRoutineFor(simulation: SimulationDto | null, enabled: boolean) {
  const api = useApi();
  const [found, setFound] = useState<{ id: string; has: boolean } | null>(null);
  const simulationId = enabled && simulation ? simulation.id : null;

  useEffect(() => {
    if (!simulationId || !simulation) return;
    let cancelled = false;
    const today = toDateKey(new Date());
    api(routinesPath({ from: today, to: today }), { headers: { "Cache-Control": "no-cache" } })
      .then((r) => r.json() as Promise<RoutinesResponse>)
      .then((data) => !cancelled && setFound({ id: simulationId, has: !!routineForProduct(data.routines, simulationProduct(simulation)) }))
      // Unknown: the screen offers routine setup, which edits an existing routine anyway.
      .catch(() => !cancelled && setFound({ id: simulationId, has: false }));
    return () => {
      cancelled = true;
    };
  }, [api, simulationId]); // eslint-disable-line react-hooks/exhaustive-deps

  return found && found.id === simulationId ? found.has : null;
}

export function routinesPath({ from, to }: RoutineRange): `/api/${string}` {
  return `/api/routines?from=${from}&to=${to}`;
}

/** Saving took longer than polling waits: it may still land, so the user is asked to try again. */
export class RoutineSaveTimeout extends Error {}

/** A tick that failed to send is sent once more after this. */
const TASK_RETRY_MS = 600;

// Inngest usually writes within a second, but a busy queue can take much longer. Poll quickly,
// then back off, for ~30 seconds before reporting the save as slow (it may still land).
const CONFIRM_DELAYS_MS = [
  250, 400, 600, 800, 1000, 1000, 1500, 1500, 2000, 2000, 2000, 2000, 3000, 3000, 3000, 3000, 3000,
];

/**
 * The user's routines and their completed tasks in `range`. Reloads whenever the screen comes into
 * focus, so My Schedule shows edits made on the setup screen. Keeps showing the last data while
 * reloading.
 */
export function useRoutines(range: RoutineRange) {
  const api = useApi();
  const [state, setState] = useState<
    { status: "loading" } | { status: "error" } | { status: "ready"; data: RoutinesResponse; range: RoutineRange }
  >({ status: "loading" });
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    try {
      const response = await api(routinesPath(range), { headers: { "Cache-Control": "no-cache" } });
      const data = (await response.json()) as RoutinesResponse;
      // The same answer as shown (coming back to Home, most often): nothing to draw again.
      if (request === latest.current)
        setState((current) =>
          current.status === "ready" && current.range.from === range.from && current.range.to === range.to && sameData(current.data, data)
            ? current
            : { status: "ready", data, range },
        );
    } catch (err) {
      console.warn("Loading routines failed:", err);
      if (request === latest.current)
        setState((current) => (current.status === "ready" ? current : { status: "error" }));
    }
    // `range` is compared by its days, not by object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, range.from, range.to]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  /** Shows data a confirmed action returned, unless a newer load has already replaced it. */
  const replace = useCallback((data: RoutinesResponse, dataRange: RoutineRange) => {
    latest.current++;
    setState({ status: "ready", data, range: dataRange });
  }, []);

  /**
   * Records a tick the server confirmed in the loaded week (no reload needed). A load already on
   * its way may predate it, so it is superseded.
   */
  const patchCompletion = useCallback((routineId: string, date: DateKey, slot: Slot, completed: boolean) => {
    latest.current++;
    setState((current) => {
      if (current.status !== "ready" || date < current.range.from || date > current.range.to) return current;
      const key = completionKey(routineId, date, slot);
      const others = current.data.completions.filter((c) => completionKey(c.routineId, c.date, c.slot) !== key);
      const completions = completed ? [...others, { routineId, date, slot }] : others;
      return { ...current, data: { ...current.data, completions } };
    });
  }, []);

  return { state, reload: load, replace, patchCompletion };
}

/**
 * Routine actions. Creating and editing a routine is sent to an API route, which queues it in
 * Inngest, then confirmed by polling until the database shows it; only then does the promise
 * resolve, with fresh data for `range`. Every attempt has its own request id: repeats are harmless
 * on the server (one routine per product), and a failed attempt never blocks the next one.
 * Ticking a task is written at once by its route (setTask): the screen shows it before it lands.
 * Every confirmed change also refreshes the home screen widgets.
 */
export function useRoutineActions() {
  const api = useApi();

  const confirm = useCallback(
    async (range: RoutineRange, done: (data: RoutinesResponse) => boolean) => {
      for (const delay of CONFIRM_DELAYS_MS) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        try {
          const response = await api(routinesPath(range), { headers: { "Cache-Control": "no-cache" } });
          const data = (await response.json()) as RoutinesResponse;
          if (done(data)) return data;
        } catch (err) {
          // A failed poll isn't a failed save: keep waiting, unless the session is gone.
          if (err instanceof ApiError && err.status === 401) throw err;
        }
      }
      throw new RoutineSaveTimeout("Routine change not confirmed in time");
    },
    [api],
  );

  const createRoutine = useCallback(
    async (product: RoutineProductInput, config: RoutineConfig, today: DateKey, range: RoutineRange, simulationId?: string) => {
      const requestId = randomUUID();
      await api("/api/routines", {
        method: "POST",
        json: {
          requestId,
          product: product.productId
            ? { productId: product.productId }
            : { name: product.name, brand: product.brand, category: product.category },
          simulationId: simulationId ?? null,
          config,
          startsOn: today,
        },
      });
      const data = await confirm(range, (data) => data.routines.some((routine) => routine.lastRequestId === requestId));
      requestWidgetRefresh();
      return data;
    },
    [api, confirm],
  );

  const updateRoutine = useCallback(
    async (
      routineId: string,
      change: { config?: RoutineConfig; status?: { status: RoutineStatus; on: DateKey } },
      range: RoutineRange,
    ) => {
      const requestId = randomUUID();
      await api(`/api/routines/${routineId}`, { method: "PATCH", json: { requestId, ...change } });
      const data = await confirm(range, (data) =>
        data.routines.some((routine) => routine.id === routineId && routine.lastRequestId === requestId),
      );
      requestWidgetRefresh();
      return data;
    },
    [api, confirm],
  );

  /**
   * Ticks or unticks one task; resolves once it is in the database (a single small write, usually
   * a few hundred milliseconds). A passing network error is tried once more; repeating is harmless
   * (one record per ticked task).
   */
  const setTask = useCallback(
    async (routineId: string, date: DateKey, slot: Slot, completed: boolean) => {
      const send = () =>
        api(`/api/routines/${routineId}/tasks`, { method: "PUT", json: { requestId: randomUUID(), date, slot, completed } });
      try {
        await send();
      } catch (err) {
        // The session is gone, or the server said no (not due, not found): asking again won't help.
        if (err instanceof ApiError && err.status < 500) throw err;
        await new Promise((resolve) => setTimeout(resolve, TASK_RETRY_MS));
        await send();
      }
      // The Daily Routine widget shows the tick too.
      requestWidgetRefresh();
    },
    [api],
  );

  return { createRoutine, updateRoutine, setTask };
}
