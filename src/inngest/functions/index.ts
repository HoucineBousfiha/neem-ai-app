import { deleteUser } from "./delete-user";
import { saveRoutine } from "./save-routine";
import { sendRoutineReminders } from "./send-routine-reminders";
import { setRoutineTask } from "./set-routine-task";
import { syncClerkUser } from "./sync-clerk-user";
import { syncEntitlement } from "./sync-entitlement";
import { syncPushDevice } from "./sync-push-device";

export const functions = [
  syncClerkUser,
  deleteUser,
  syncEntitlement,
  saveRoutine,
  setRoutineTask,
  syncPushDevice,
  sendRoutineReminders,
];
