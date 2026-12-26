import { chatRoutes } from "@/lib/server/marketplace/chat-routes";

/** The buyer's chats with shops (PLAN.md 7.12). */
export const { list: GET } = chatRoutes("buyer");
