import { randomUUID } from "expo-crypto";
import type { ImageSource } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import type { RoutineDto, RoutinesResponse } from "@/lib/server/routines";
import type { SimulationDto } from "@/lib/simulation-client";
import { ApiError, useApi } from "@/lib/api";
import { remoteImages } from "@/lib/remote-images";
import {
  completionKey,
  type DateKey,
  type LabelDirections,
  type RoutineConfig,
  type RoutineStatus,
  type Slot,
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
  /** Verified label directions; null when nobody verified them. */
  label: LabelDirections | null;
  /** ImageKit path, once the product photo is stored there. */
  imagePath: string | null;
  /** The user's own photo of the product (signed URL), when there is no public image. */
  photoUrl?: string | null;
  /** Placeholder data standing in for product analysis: the screen says so. */
  sample: boolean;
};

/**
 * The product of a simulation, for setting up its routine: the catalog product when the label was
 * verified, else the name as read (or typed). No label directions are claimed for it.
 */
export function simulationProduct(simulation: SimulationDto): RoutineProductInput {
  const { product } = simulation;
  return {
    productId: product.productId,
    name: product.name ?? product.brand ?? "",
    brand: product.name ? product.brand : null,
    category: product.category,
    label: null,
    imagePath: null,
    sample: false,
  };
}

/** Photo of the sample serum (Unsplash License, by Content Pixie), in ImageKit. */
const SAMPLE_PRODUCT_IMAGE = "neem/products/sample-niacinamide-serum-v1.jpg";

/**
 * The product of the simulation the user just saved. Product analysis and the simulation pipeline
 * don't exist yet (PLAN.md M3/M4), so this is a sample niacinamide serum with no verified label
 * directions, flagged as a sample. Replace it with the analyzed product once scans are analyzed.
 */
export function simulatedProduct(): RoutineProductInput {
  return {
    productId: null,
    name: "Niacinamide Serum",
    brand: null,
    category: "serum",
    label: null,
    imagePath: SAMPLE_PRODUCT_IMAGE,
    sample: true,
  };
}

/**
 * The photo to show for a routine's product. The server keeps no image for products the app named
 * itself (nothing verified it), so routines saved from the sample show the sample's photo.
 */
export function routineImagePath(routine: Routine) {
  if (routine.productImagePath) return routine.productImagePath;
  const sample = simulatedProduct();
  return routine.productId === null && routine.productName === sample.name && routine.productBrand === sample.brand
    ? sample.imagePath
    : null;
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

export function routinesPath({ from, to }: RoutineRange): `/api/${string}` {
  return `/api/routines?from=${from}&to=${to}`;
}

/** Saving took longer than polling waits: it may still land, so the user is asked to try again. */
export class RoutineSaveTimeout extends Error {}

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
      if (request === latest.current) setState({ status: "ready", data, range });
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

  return { state, reload: load, replace };
}

/**
 * Routine actions. Each one is sent to an API route, which queues it in Inngest, then confirmed by
 * polling until the database shows it; only then does the promise resolve, with fresh data for
 * `range`. Every attempt has its own request id: repeats are harmless on the server (one routine
 * per product, one record per completed task), and a failed attempt never blocks the next one.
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
      return confirm(range, (data) => data.routines.some((routine) => routine.lastRequestId === requestId));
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
      return confirm(range, (data) =>
        data.routines.some((routine) => routine.id === routineId && routine.lastRequestId === requestId),
      );
    },
    [api, confirm],
  );

  const setTask = useCallback(
    async (routineId: string, date: DateKey, slot: Slot, completed: boolean, range: RoutineRange) => {
      const requestId = randomUUID();
      await api(`/api/routines/${routineId}/tasks`, { method: "PUT", json: { requestId, date, slot, completed } });
      const key = completionKey(routineId, date, slot);
      return confirm(
        range,
        (data) => data.completions.some((c) => completionKey(c.routineId, c.date, c.slot) === key) === completed,
      );
    },
    [api, confirm],
  );

  return { createRoutine, updateRoutine, setTask };
}
