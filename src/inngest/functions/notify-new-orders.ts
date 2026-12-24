import { notifyNewOrders as notify } from "@/lib/server/marketplace/order-notifications";

import { inngest, ordersPlaced } from "../client";

/** A checkout placed orders: each shop's members hear about theirs (inbox and push). */
export const notifyNewOrders = inngest.createFunction(
  { id: "notify-new-orders", triggers: [ordersPlaced], retries: 3 },
  async ({ event, step }) => step.run("notify", () => notify(event.data.numbers)),
);
