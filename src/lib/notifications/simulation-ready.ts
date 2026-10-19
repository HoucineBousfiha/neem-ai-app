import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import type { TFunction } from "i18next";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { isSimulationReadyData, SIMULATION_READY_CHANNEL } from "@/lib/push-shared";

import { isReminderData } from "./reminders";

/** Android: the channel "your simulation is ready" notices arrive on (Settings lists it apart from reminders). */
export async function configureSimulationReadyChannel(t: TFunction) {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(SIMULATION_READY_CHANNEL, {
    name: t("notifications.simulationChannelName"),
    description: t("notifications.simulationChannelDescription"),
    importance: Notifications.AndroidImportance.HIGH,
  });
}

/**
 * Android: shows a "simulation ready" push that arrived as FCM data (in the app or in the
 * background). iOS shows it itself, from the APNs alert.
 */
export async function presentSimulationReady(data: Record<string, unknown>) {
  const { title, body } = data;
  if (!isSimulationReadyData(data) || typeof title !== "string" || typeof body !== "string") return false;
  await Notifications.scheduleNotificationAsync({
    // One notice per simulation.
    identifier: `simulation-ready:${data.simulationId}`,
    content: { title, body, data: { type: data.type, simulationId: data.simulationId }, sound: "default" },
    trigger: { channelId: SIMULATION_READY_CHANNEL },
  });
  return true;
}

/** A notification's data: an object in the app, a JSON string in some Android background deliveries. */
function dataOf(response: Notifications.NotificationResponse): unknown {
  const content = response.notification.request.content as Notifications.NotificationContent & { dataString?: string };
  if (content.data && Object.keys(content.data).length > 0) return content.data;
  try {
    return content.dataString ? JSON.parse(content.dataString) : null;
  } catch {
    return null;
  }
}

/**
 * Tapping a notification opens what it's about, whether the app was open, in the background or
 * closed (the tap that launched it): "your simulation is ready" opens that simulation (the free
 * simulation in its flow, later ones in the Plus flow), a routine reminder opens Home, where today's
 * tasks are. Waits until the app's screens are mounted and the account is ready (`enabled`). Each
 * tap is handled once; snooze buttons are not taps (they're handled where the reminder is).
 */
export function useNotificationTaps(enabled: boolean, freeSimulation: boolean) {
  const handled = useRef(new Set<string>());
  const free = useRef(freeSimulation);
  useEffect(() => {
    free.current = freeSimulation;
  });

  useEffect(() => {
    if (!enabled || Platform.OS === "web") return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const data = dataOf(response);
      const key = response.notification.request.identifier;
      if (handled.current.has(key)) return;
      if (isReminderData(data)) {
        handled.current.add(key);
        Notifications.clearLastNotificationResponse();
        // Today's tasks; during the free simulation there is no schedule yet, the app just opens.
        if (!free.current) router.navigate("/home");
        return;
      }
      if (!isSimulationReadyData(data)) return;
      handled.current.add(key);
      Notifications.clearLastNotificationResponse();
      // navigate, not push: if that simulation is already open (e.g. Preparing moved on to it), go there.
      router.navigate({
        pathname: free.current ? "/free-simulation/simulation" : "/simulate/simulation",
        params: { simulationId: data.simulationId },
      });
    };
    // The tap that launched (or brought back) the app, then any tap while it runs.
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [enabled]);
}
