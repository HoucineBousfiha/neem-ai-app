// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, asc, between, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/db";
import { productScans, products, routineCompletions, routines, simulations } from "@/db/schema";
import type { RoutineProduct } from "@/inngest/client";
import { trackEvent } from "@/lib/server/events";
import { signedImageUrl } from "@/lib/server/imagekit";
import {
  type DateKey,
  isUuid,
  type LabelDirections,
  type RoutineConfig,
  routinePlan,
  type RoutineStatus,
  type ScheduledRoutine,
  type Slot,
  parseNamedProduct,
} from "@/lib/routine-schedule";

/** A routine as the app receives it: the schedule fields plus the product to show. */
export type RoutineDto = ScheduledRoutine & {
  productId: string | null;
  productName: string;
  productBrand: string | null;
  productCategory: string | null;
  productImagePath: string | null;
  /**
   * The user's own photo of the product (their latest scan of it), signed: shown when the product
   * has no public image. Private, so it is never copied into the shared catalog.
   */
  productPhotoUrl: string | null;
  simulationId: string | null;
  lastRequestId: string;
};

// Wide enough for the product card on My Schedule on any phone (served at most at its own size).
const PHOTO_WIDTH = 768;

/**
 * Adds each routine's product photo from the user's own scans, where the product has no image,
 * `width` pixels wide (the widgets ask for small copies): the latest scan of the catalog product,
 * else the photo of the simulation the routine was set up from (products the label didn't verify
 * have no catalog row, but the user still scanned them).
 */
async function withPhotos<T extends { productId: string | null; productImagePath: string | null; simulationId: string | null }>(
  userId: string,
  rows: T[],
  width = PHOTO_WIDTH,
) {
  const missing = rows.filter((r) => !r.productImagePath);
  const ids = [...new Set(missing.filter((r) => r.productId).map((r) => r.productId!))];
  const simulationIds = [...new Set(missing.filter((r) => r.simulationId).map((r) => r.simulationId!))];
  const latest = new Map<string, string>();
  const simulationPhotos = new Map<string, string>();
  await Promise.all([
    ids.length > 0 &&
      db
        .select({ productId: productScans.productId, path: productScans.frontImagePath })
        .from(productScans)
        .where(and(eq(productScans.userId, userId), inArray(productScans.productId, ids)))
        .orderBy(desc(productScans.createdAt))
        .then((scans) => {
          for (const scan of scans) if (scan.productId && scan.path && !latest.has(scan.productId)) latest.set(scan.productId, scan.path);
        }),
    simulationIds.length > 0 &&
      db
        .select({ id: simulations.id, snapshot: simulations.productSnapshot, path: productScans.frontImagePath })
        .from(simulations)
        .innerJoin(productScans, eq(productScans.id, simulations.productScanId))
        .where(and(eq(simulations.userId, userId), inArray(simulations.id, simulationIds)))
        .then((sims) => {
          for (const sim of sims) {
            const path = sim.snapshot ? sim.snapshot.imagePath : sim.path;
            if (path) simulationPhotos.set(sim.id, path);
          }
        }),
  ]);
  return rows.map((row) => {
    const path = row.productImagePath
      ? undefined
      : ((row.productId ? latest.get(row.productId) : undefined) ??
        (row.simulationId ? simulationPhotos.get(row.simulationId) : undefined));
    return { ...row, productPhotoUrl: path ? signedImageUrl(path, width) : null };
  });
}

export type RoutinesResponse = {
  routines: RoutineDto[];
  /** Completed tasks between `from` and `to`. */
  completions: { routineId: string; date: DateKey; slot: Slot }[];
};

const routineColumns = {
  id: routines.id,
  productId: routines.productId,
  productName: routines.productName,
  productBrand: routines.productBrand,
  productCategory: routines.productCategory,
  productImagePath: routines.productImagePath,
  simulationId: routines.simulationId,
  morning: routines.morning,
  evening: routines.evening,
  frequency: routines.frequency,
  weekdays: routines.weekdays,
  morningReminder: routines.morningReminder,
  eveningReminder: routines.eveningReminder,
  status: routines.status,
  startsOn: routines.startsOn,
  pausedOn: routines.pausedOn,
  lastRequestId: routines.lastRequestId,
  usagePlan: routines.usagePlan,
  productDirections: products.usageDirections,
};

/** A routine row with its plan worked out (see routinePlan). */
function withPlan<T extends { usagePlan: LabelDirections | null; productDirections: LabelDirections | null; productCategory: string | null }>(
  { usagePlan, productDirections, ...row }: T,
) {
  return { ...row, label: routinePlan(usagePlan, productDirections, row.productCategory) };
}

/**
 * The user's routines, oldest first, so products keep their place on My Schedule. `photoWidth`
 * sizes the user's own product photos (see withPhotos).
 */
export async function listRoutines(userId: string, photoWidth?: number): Promise<RoutineDto[]> {
  const rows = await db
    .select(routineColumns)
    .from(routines)
    .leftJoin(products, eq(products.id, routines.productId))
    .where(eq(routines.userId, userId))
    .orderBy(asc(routines.createdAt));
  return withPhotos(userId, rows.map(withPlan), photoWidth);
}

/** One of the user's routines, or null when it doesn't exist or belongs to someone else. */
export async function findRoutine(userId: string, routineId: string): Promise<RoutineDto | null> {
  if (!isUuid(routineId)) return null;
  const [row] = await db
    .select(routineColumns)
    .from(routines)
    .leftJoin(products, eq(products.id, routines.productId))
    .where(and(eq(routines.id, routineId), eq(routines.userId, userId)));
  if (!row) return null;
  const [withPhoto] = await withPhotos(userId, [withPlan(row)]);
  return withPhoto;
}

export async function listCompletions(userId: string, from: DateKey, to: DateKey) {
  return db
    .select({ routineId: routineCompletions.routineId, date: routineCompletions.date, slot: routineCompletions.slot })
    .from(routineCompletions)
    .where(and(eq(routineCompletions.userId, userId), between(routineCompletions.date, from, to)));
}

// ---- Products ----------------------------------------------------------------------------------

type ProductResult = { product: RoutineProduct; label: LabelDirections | null } | { error: "invalid_product" };

/**
 * The product a new routine is for. An analyzed product comes from the catalog, with its verified
 * label directions; the app's copy is ignored. Without one (the simulation is still a mock), the
 * app sends the product's name: it gets no label directions and no image, since nothing verified it.
 * A reported product (or one no longer shared) goes by what the user's own scan of it read.
 */
export async function resolveProduct(userId: string, input: unknown): Promise<ProductResult> {
  if (typeof input !== "object" || input === null) return { error: "invalid_product" };
  const body = input as Record<string, unknown>;

  if (body.productId != null) {
    if (!isUuid(body.productId)) return { error: "invalid_product" };
    const [row] = await db.select().from(products).where(eq(products.id, body.productId));
    if (!row) return { error: "invalid_product" };
    if (row.sharing !== "on") {
      const [own] = await db
        .select({ extraction: productScans.extraction })
        .from(productScans)
        .where(and(eq(productScans.userId, userId), eq(productScans.productId, row.id)))
        .orderBy(desc(productScans.createdAt))
        .limit(1);
      if (!own?.extraction.name) return { error: "invalid_product" };
      const { name, brand, category } = own.extraction;
      return { product: { productId: row.id, key: `catalog:${row.normalizedKey}`, name, brand, category, imagePath: null }, label: null };
    }
    return {
      product: {
        productId: row.id,
        key: `catalog:${row.normalizedKey}`,
        name: row.name,
        brand: row.brand,
        category: row.category,
        imagePath: row.imagePath,
      },
      label: row.usageDirections ?? null,
    };
  }

  const named = parseNamedProduct(body);
  if (!named) return { error: "invalid_product" };
  return {
    product: {
      productId: null,
      key: named.key,
      name: named.name,
      brand: named.brand,
      category: named.category,
      imagePath: null,
    },
    label: null,
  };
}

// ---- Writes (Inngest functions only) ------------------------------------------------------------

/**
 * Creates the routine, or updates the user's existing routine for the same product (setting a
 * product up again edits it rather than adding a second one). Its start date and history stay.
 * Safe to retry: the same request writes the same row.
 */
export async function upsertRoutine(data: {
  userId: string;
  requestId: string;
  product: RoutineProduct;
  simulationId: string | null;
  config: RoutineConfig;
  startsOn: DateKey;
  usagePlan?: LabelDirections | null;
}) {
  const { userId, requestId, product, simulationId, config, startsOn, usagePlan = null } = data;
  const fields = {
    usagePlan,
    productId: product.productId,
    productName: product.name,
    productBrand: product.brand,
    productCategory: product.category,
    productImagePath: product.imagePath,
    ...config,
    lastRequestId: requestId,
  };
  const [row] = await db
    .insert(routines)
    .values({ userId, productKey: product.key, simulationId, startsOn, ...fields })
    .onConflictDoUpdate({
      target: [routines.userId, routines.productKey],
      set: {
        ...fields,
        simulationId: sql`coalesce(excluded.simulation_id, ${routines.simulationId})`,
        status: "active",
        pausedOn: null,
        updatedAt: sql`now()`,
      },
    })
    .returning({ id: routines.id });
  // Set up from a simulation: that simulation's flow is finished (the app says so too, see finishRoutineStep).
  if (simulationId) {
    await db
      .update(simulations)
      .set({ routineStepAt: sql`coalesce(${simulations.routineStepAt}, now())` })
      .where(and(eq(simulations.id, simulationId), eq(simulations.userId, userId)));
  }
  await trackEvent(userId, "routine_saved", { fromSimulation: simulationId !== null }, `routine_saved:${requestId}`);
  return row.id;
}

/** Applies an edit to one of the user's routines; false when it isn't theirs. */
export async function updateRoutine(data: {
  userId: string;
  requestId: string;
  routineId: string;
  config?: RoutineConfig;
  status?: { status: RoutineStatus; on: DateKey };
}) {
  const { userId, requestId, routineId, config, status } = data;
  const updated = await db
    .update(routines)
    .set({
      ...config,
      ...(status && {
        status: status.status,
        // Pausing keeps the days before `on`; resuming schedules every day again.
        pausedOn: status.status === "paused" ? status.on : null,
      }),
      lastRequestId: requestId,
      updatedAt: sql`now()`,
    })
    .where(and(eq(routines.id, routineId), eq(routines.userId, userId)))
    .returning({ id: routines.id });
  return updated.length > 0;
}

/** Records or clears one completed task. Repeats change nothing: the primary key keeps one row. */
export async function setTaskCompleted(data: {
  userId: string;
  routineId: string;
  date: DateKey;
  slot: Slot;
  completed: boolean;
}) {
  const { userId, routineId, date, slot, completed } = data;
  if (completed) {
    await db.insert(routineCompletions).values({ routineId, userId, date, slot }).onConflictDoNothing();
  } else {
    await db
      .delete(routineCompletions)
      .where(
        and(
          eq(routineCompletions.routineId, routineId),
          eq(routineCompletions.userId, userId),
          eq(routineCompletions.date, date),
          eq(routineCompletions.slot, slot),
        ),
      );
  }
}
