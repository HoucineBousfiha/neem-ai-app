// Server-only. The FCM message saying a simulation is ready (or couldn't finish), in the device's language. Imports use
// relative .ts paths, not "@/" aliases, so Node's test runner can load this file directly.
import ar from "../../i18n/locales/ar.ts";
import en from "../../i18n/locales/en.ts";
import fr from "../../i18n/locales/fr.ts";
import { SIMULATION_READY_CHANNEL, type SimulationReadyData } from "../push-shared.ts";
import type { FcmMessage } from "./fcm.ts";

const STRINGS = { en: en.notifications, fr: fr.notifications, ar: ar.notifications };

/** The push's text in the device's app language (English when it's unknown). */
export function simulationReadyText(locale: string, productName: string | null, failed = false) {
  const strings = STRINGS[locale as keyof typeof STRINGS] ?? STRINGS.en;
  if (failed) return { title: strings.simulationFailedTitle, body: strings.simulationFailedBody };
  return {
    title: strings.simulationReadyTitle,
    body: productName ? strings.simulationReadyBody.replace("{{product}}", productName) : strings.simulationReadyBodyGeneric,
  };
}

// Still worth showing a day later (the result is saved); FCM drops it after that.
const READY_TTL_SECONDS = 24 * 60 * 60;

/**
 * The FCM message for one device. iOS: an alert iOS shows itself, carrying the simulation to open.
 * Android: data only, shown by the app on its "simulation ready" channel (like routine reminders),
 * so a tap reaches the same handler on both.
 */
export function simulationReadyMessage(
  device: { token: string; platform: "ios" | "android"; locale: string },
  simulation: { id: string; productName: string | null; failed?: boolean },
): FcmMessage {
  const { title, body } = simulationReadyText(device.locale, simulation.productName, simulation.failed);
  const data: SimulationReadyData = { type: "simulation-ready", simulationId: simulation.id, ...(simulation.failed && { failed: "1" as const }) };

  if (device.platform === "android") {
    return { token: device.token, data: { ...data, title, body }, android: { priority: "HIGH", ttl: `${READY_TTL_SECONDS}s` } };
  }
  return {
    token: device.token,
    data,
    apns: {
      headers: {
        "apns-push-type": "alert",
        "apns-priority": "10",
        // One notice per simulation, even if it were sent twice (a later "ready" replaces "couldn't finish").
        "apns-collapse-id": `simulation-${simulation.id}`,
      },
      payload: {
        aps: { alert: { title, body }, sound: "default", "thread-id": SIMULATION_READY_CHANNEL },
        // expo-notifications reads a remote notification's data from "body".
        body: data,
      },
    },
  };
}
