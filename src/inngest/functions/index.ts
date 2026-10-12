import { deleteUser } from "./delete-user";
import { syncClerkUser } from "./sync-clerk-user";

export const functions = [syncClerkUser, deleteUser];
