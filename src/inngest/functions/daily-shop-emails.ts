import { cron, NonRetriableError } from "inngest";

import { dailyEmailsOn, findDailyEmails, sendDailyEmail } from "@/lib/server/marketplace/daily-email";
import { ResendError } from "@/lib/server/resend";

import { dailyShopEmailDue, inngest } from "../client";

/** Events in one send. */
const CHUNK = 400;

/** Every morning at 8:00 in Morocco: finds who has something waiting for their shop. */
export const findDailyShopEmails = inngest.createFunction({ id: "find-daily-shop-emails", triggers: [cron("TZ=Africa/Casablanca 0 8 * * *")] }, async ({ step }) => {
  if (!dailyEmailsOn) return { skipped: "off" };
  const day = await step.run("day", () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date()));
  const people = await step.run("find", () => findDailyEmails(day));
  for (let at = 0; at < people.length; at += CHUNK) {
    await step.sendEvent(
      `ask-${at}`,
      people.slice(at, at + CHUNK).map((userId) => dailyShopEmailDue.create({ userId, day }, { id: `seller-daily-${day}-${userId}` })),
    );
  }
  return { people: people.length };
});

/** One person's email. Two a second at most, under Resend's limit, so other emails still pass. */
export const sendDailyShopEmail = inngest.createFunction(
  { id: "send-daily-shop-email", triggers: [dailyShopEmailDue], throttle: { limit: 2, period: "1s" }, retries: 3 },
  async ({ event, step }) => {
    if (!dailyEmailsOn) return { skipped: "off" };
    return step.run("send", async () => {
      try {
        return await sendDailyEmail(event.data.userId, event.data.day);
      } catch (err) {
        // A refused address won't get better; a limit or an outage will.
        if (err instanceof ResendError && err.status < 500 && err.status !== 429) throw new NonRetriableError(err.message);
        throw err;
      }
    });
  },
);
