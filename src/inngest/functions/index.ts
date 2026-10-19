import { deleteUser } from "./delete-user";
import { personalizeFace } from "./personalize-face";
import { runSimulation } from "./run-simulation";
import { saveRoutine } from "./save-routine";
import { sendRoutineReminders } from "./send-routine-reminders";
import { syncClerkUser } from "./sync-clerk-user";
import { syncEntitlement } from "./sync-entitlement";
import { syncPushDevice } from "./sync-push-device";

export const functions = [
  syncClerkUser,
  deleteUser,
  syncEntitlement,
  saveRoutine,
  syncPushDevice,
  sendRoutineReminders,
  runSimulation,
  personalizeFace,
];
