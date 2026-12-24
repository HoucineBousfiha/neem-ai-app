// Server-only: after an order moves, ask Inngest to tell whoever should hear about it. The move is
// already saved, so a failure here is logged and never fails the request.

import { inngest, orderMoved, returnMoved } from "@/inngest/client";
import type { OrderActor, OrderStatus, ReturnStatus } from "@/shared/marketplace";

export async function announceMove(number: string, status: OrderStatus, actor: OrderActor) {
  try {
    // One event per order and status: a retried move doesn't notify twice.
    await inngest.send(orderMoved.create({ number, status, actor }, { id: `order-${number}-${status}` }));
  } catch (err) {
    console.error("Order move event failed:", err instanceof Error ? err.message : err);
  }
}

/** After a return moves: the buyer or the shop hears about it. One event per order and return status. */
export async function announceReturn(number: string, status: ReturnStatus) {
  try {
    await inngest.send(returnMoved.create({ number, status }, { id: `return-${number}-${status}` }));
  } catch (err) {
    console.error("Return move event failed:", err instanceof Error ? err.message : err);
  }
}
