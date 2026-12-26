import { findDailyShopEmails, sendDailyShopEmail } from "./daily-shop-emails";
import { deleteUser } from "./delete-user";
import { notifyMessage } from "./notify-message";
import { notifyNewOrders } from "./notify-new-orders";
import { notifyOrderMoved, notifyReturnMoved, orderJobs } from "./order-jobs";
import { personalizeFace } from "./personalize-face";
import { proposeSimulation } from "./propose-simulation";
import { recoverStalledRuns } from "./recover-stalled-runs";
import { runSimulation } from "./run-simulation";
import { saveRoutine } from "./save-routine";
import { sendRoutineReminders } from "./send-routine-reminders";
import { syncClerkUser } from "./sync-clerk-user";
import { syncEntitlement } from "./sync-entitlement";
import { syncPushDevice } from "./sync-push-device";
import { trimScanPhotosNightly } from "./trim-scan-photos";

export const functions = [
  syncClerkUser,
  deleteUser,
  syncEntitlement,
  saveRoutine,
  syncPushDevice,
  sendRoutineReminders,
  runSimulation,
  personalizeFace,
  trimScanPhotosNightly,
  recoverStalledRuns,
  proposeSimulation,
  notifyNewOrders,
  notifyOrderMoved,
  orderJobs,
  notifyReturnMoved,
  notifyMessage,
  findDailyShopEmails,
  sendDailyShopEmail,
];
