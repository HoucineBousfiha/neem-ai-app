import { cron } from "inngest";

import { closeReturnWindows, expireOrder, expiredOrderNumbers } from "@/lib/server/marketplace/order-jobs";
import { notifyOrderMoved as notify, notifyReturnMoved as notifyReturn } from "@/lib/server/marketplace/order-notifications";

import { inngest, orderMoved, returnMoved } from "../client";

// Timed-out orders handled per run; a backlog clears over the next runs.
const BATCH = 100;

/** An order moved: the buyer or the shop hears about it (inbox and push). */
export const notifyOrderMoved = inngest.createFunction(
  { id: "notify-order-moved", triggers: [orderMoved], retries: 3 },
  async ({ event, step }) => step.run("notify", () => notify(event.data.number, event.data.status, event.data.actor)),
);

/** A return moved: the buyer or the shop hears about it (inbox and push). */
export const notifyReturnMoved = inngest.createFunction(
  { id: "notify-return-moved", triggers: [returnMoved], retries: 3 },
  async ({ event, step }) => step.run("notify", () => notifyReturn(event.data.number, event.data.status)),
);

/**
 * Every 15 minutes: orders the shop hasn't confirmed within 48 hours are cancelled (stock back on
 * sale, the buyer and the shop told), and delivered orders past their 7-day return window close.
 * Each order is its own steps, so one failure is retried alone.
 */
export const orderJobs = inngest.createFunction(
  { id: "order-jobs", triggers: [cron("TZ=UTC */15 * * * *")], concurrency: { limit: 1 } },
  async ({ step }) => {
    const numbers = await step.run("find-expired", () => expiredOrderNumbers(BATCH));
    let expired = 0;
    for (const number of numbers) {
      const cancelled = await step.run(`expire-${number}`, () => expireOrder(number));
      if (!cancelled) continue;
      expired++;
      await step.run(`notify-${number}`, () => notify(number, "cancelled", "system"));
    }
    const closed = await step.run("close-return-windows", () => closeReturnWindows());
    return { expired, closed };
  },
);
