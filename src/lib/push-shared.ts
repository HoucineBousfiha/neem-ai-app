// Shared by the app and the server: no app-only imports (the server's tests run it in plain Node).
//
// The pushes the server sends besides reminders ("your simulation is ready", a shop's new order):
// their data and, on Android, their notification channels.

/** Android notification channel for "your simulation is ready" (apart from routine reminders). */
export const SIMULATION_READY_CHANNEL = "simulation-ready";

/**
 * What the push carries besides its text: which simulation to open when it's tapped. `failed: "1"`
 * when it couldn't finish (the simulation then opens on its Retry); FCM data values are strings.
 */
export type SimulationReadyData = { type: "simulation-ready"; simulationId: string; failed?: "1" };

export function isSimulationReadyData(data: unknown): data is SimulationReadyData {
  const value = data as Partial<SimulationReadyData> | null;
  return value?.type === "simulation-ready" && typeof value.simulationId === "string" && value.simulationId.length > 0;
}

/** Android notification channel for a shop's new orders. */
export const SHOP_ORDER_CHANNEL = "shop-orders";

/** A shop's "new order" push: which order to open when it's tapped. */
export type ShopOrderData = { type: "shop-order"; orderNumber: string };

export function isShopOrderData(data: unknown): data is ShopOrderData {
  const value = data as Partial<ShopOrderData> | null;
  return value?.type === "shop-order" && typeof value.orderNumber === "string" && value.orderNumber.length > 0;
}

/** Android notification channel for a buyer's order updates (confirmed, on its way, delivered…). */
export const ORDER_UPDATE_CHANNEL = "order-updates";

/** A buyer's order update push: which of their orders to open when it's tapped. */
export type OrderUpdateData = { type: "order-update"; orderNumber: string };

export function isOrderUpdateData(data: unknown): data is OrderUpdateData {
  const value = data as Partial<OrderUpdateData> | null;
  return value?.type === "order-update" && typeof value.orderNumber === "string" && value.orderNumber.length > 0;
}

/** Android notification channel for messages between buyers and shops. */
export const CHAT_CHANNEL = "chats";

/** A new message: which chat to open, as the buyer (`chat` is the shop's slug) or as the shop (the chat's id). */
export type ChatData = { type: "chat"; side: "buyer" | "shop"; chat: string };

export function isChatData(data: unknown): data is ChatData {
  const value = data as Partial<ChatData> | null;
  return value?.type === "chat" && (value.side === "buyer" || value.side === "shop") && typeof value.chat === "string" && value.chat.length > 0;
}
