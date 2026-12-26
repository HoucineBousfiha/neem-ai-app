import { chatRoutes } from "@/lib/server/marketplace/chat-routes";

/** A shop's chats with buyers, for anyone in its team (PLAN.md 7.12). */
export const { list: GET } = chatRoutes("shop");
