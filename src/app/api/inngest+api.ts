import { serve } from "inngest/edge";

import { inngest } from "@/inngest/client";
import { functions } from "@/inngest/functions";

const handler = serve({ client: inngest, functions });

// Inngest's dev mode (INNGEST_DEV, local development with the Dev Server) runs functions for
// unsigned requests. On a deployed server that would let anyone trigger any function (account
// deletion included), so a production build refuses to serve them in dev mode or without the
// signing key that proves a request comes from Inngest.
const devMode = !!process.env.INNGEST_DEV && !/^(0|false)$/i.test(process.env.INNGEST_DEV);
const misconfigured =
  process.env.NODE_ENV !== "production"
    ? null
    : devMode
      ? "INNGEST_DEV is set on a production server"
      : !process.env.INNGEST_SIGNING_KEY
        ? "INNGEST_SIGNING_KEY is not set"
        : null;
if (misconfigured) console.error(`/api/inngest refuses every request: ${misconfigured}.`);

const guarded = (request: Request) => (misconfigured ? Response.json({ error: "not_configured" }, { status: 503 }) : handler(request));

export { guarded as GET, guarded as POST, guarded as PUT };
