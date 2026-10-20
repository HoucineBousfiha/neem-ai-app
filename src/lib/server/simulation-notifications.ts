// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { productScans, pushDevices, simulations } from "@/db/schema";
import { fcmConfigured, sendFcm } from "@/lib/server/fcm";
import { recordNotification } from "@/lib/server/notifications";
import { forgetDevice } from "@/lib/server/reminders";
import { simulationReadyMessage } from "@/lib/server/simulation-message";

/**
 * "Notify me when it's ready": the user asked on the preparing screen. Returns false when the
 * simulation isn't theirs or no longer in progress (the app then just shows the result).
 */
export async function requestReadyNotification(userId: string, simulationId: string) {
  const [updated] = await db
    .update(simulations)
    .set({ notifyWhenReady: true, updatedAt: new Date() })
    .where(and(eq(simulations.id, simulationId), eq(simulations.userId, userId)))
    .returning({ status: simulations.status });
  return updated ? updated.status !== "completed" && updated.status !== "failed" : null;
}

/** The bell turned off again: no push when this simulation is ready. Null when it isn't the user's. */
export async function cancelReadyNotification(userId: string, simulationId: string) {
  const [updated] = await db
    .update(simulations)
    .set({ notifyWhenReady: false, updatedAt: new Date() })
    .where(and(eq(simulations.id, simulationId), eq(simulations.userId, userId)))
    .returning({ id: simulations.id });
  return updated ? true : null;
}

/**
 * Sends "your simulation is ready" to each of the user's devices, if they asked for it. The request
 * is taken (cleared) before sending, so a retried step never sends it twice; a device FCM no longer
 * knows is forgotten. One device failing doesn't stop the others.
 */
export async function notifySimulationReady(simulationId: string) {
  if (!fcmConfigured) return { skipped: "fcm_not_configured" };
  const [sim] = await db
    .update(simulations)
    .set({ notifyWhenReady: false })
    .where(and(eq(simulations.id, simulationId), eq(simulations.notifyWhenReady, true), eq(simulations.status, "completed")))
    .returning({ id: simulations.id, userId: simulations.userId, product: simulations.productSnapshot, scanId: simulations.productScanId });
  if (!sim) return { skipped: "not_requested" };

  let productName = sim.product?.name ?? sim.product?.brand ?? null;
  if (!sim.product) {
    const [scan] = await db.select({ extraction: productScans.extraction }).from(productScans).where(eq(productScans.id, sim.scanId));
    productName = scan?.extraction.name ?? scan?.extraction.brand ?? null;
  }

  // In the app's notification inbox too (once, even if a step is retried).
  await recordNotification(sim.userId, `simulation:${sim.id}`, { kind: "simulation_ready", simulationId: sim.id, productName });

  const devices = await db.select().from(pushDevices).where(eq(pushDevices.userId, sim.userId));
  let sent = 0;
  for (const device of devices) {
    try {
      const result = await sendFcm(simulationReadyMessage(device, { id: sim.id, productName }));
      if (result === "unregistered") await forgetDevice(device.id);
      else sent++;
    } catch (err) {
      console.error("Simulation-ready push failed:", err instanceof Error ? err.message : err);
    }
  }
  return { devices: devices.length, sent };
}
