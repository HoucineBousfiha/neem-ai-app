import { notifyMessage as notify } from "@/lib/server/marketplace/chat-notify";

import { inngest, messageSent } from "../client";

/** Someone reading the chat has marked it read by then, and the rest of a burst has arrived. */
const WAIT = "8s";

/** A chat message nobody read yet: a notice in the inbox and a push. */
export const notifyMessage = inngest.createFunction({ id: "notify-chat-message", triggers: [messageSent], retries: 3 }, async ({ event, step }) => {
  await step.sleep("let-them-read", WAIT);
  return step.run("notify", () => notify(event.data.id));
});
