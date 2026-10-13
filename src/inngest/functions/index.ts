import { deleteUser } from "./delete-user";
import { syncClerkUser } from "./sync-clerk-user";
import { syncEntitlement } from "./sync-entitlement";

export const functions = [syncClerkUser, deleteUser, syncEntitlement];
