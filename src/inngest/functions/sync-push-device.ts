import { registerDevice, unregisterDevice } from "@/lib/server/reminders";

import { cancelOnUserDeletion, inngest, pushDeviceRegisterRequested, pushDeviceUnregisterRequested } from "../client";

/** Saves or removes a device's FCM token, the way /api/push-devices asked. */
export const syncPushDevice = inngest.createFunction(
  {
    id: "sync-push-device",
    triggers: [pushDeviceRegisterRequested, pushDeviceUnregisterRequested],
    cancelOn: cancelOnUserDeletion,
    // Sign-out right after a registration must land last: one write per token at a time.
    concurrency: { key: "event.data.token", limit: 1 },
  },
  async ({ event, step }) => {
    const data = event.data;
    if ("platform" in data) {
      await step.run("register-device", () => registerDevice(data));
      return { registered: true };
    }
    await step.run("unregister-device", () => unregisterDevice(data.userId, data.token));
    return { registered: false };
  },
);
