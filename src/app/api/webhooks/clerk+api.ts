import { verifyWebhook } from "@clerk/backend/webhooks";

import { clerkUserDeleted, inngest, userSyncRequested } from "@/inngest/client";

// Public route: Clerk deliveries carry no session, the signature is the only check.
export async function POST(request: Request) {
  let evt;
  try {
    evt = await verifyWebhook(request); // uses CLERK_WEBHOOK_SIGNING_SECRET
  } catch (err) {
    console.error("Clerk webhook verification failed:", err);
    return new Response("Verification failed", { status: 400 });
  }

  // svix-id dedupes Clerk's retries on the Inngest side.
  const eventId = request.headers.get("svix-id") ?? undefined;

  switch (evt.type) {
    case "user.created":
    case "user.updated":
      await inngest.send(userSyncRequested.create({ userId: evt.data.id }, { id: eventId }));
      break;
    case "user.deleted":
      if (evt.data.id) {
        await inngest.send(clerkUserDeleted.create({ userId: evt.data.id }, { id: eventId }));
      }
      break;
  }

  return new Response("OK", { status: 200 });
}
