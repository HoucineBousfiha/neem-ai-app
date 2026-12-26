import { chatRoutes } from "@/lib/server/marketplace/chat-routes";

/** One of them: read it, write in it, mark it read or block (PLAN.md 7.12). */
export const { read: GET, send: POST, change: PATCH } = chatRoutes("buyer");
