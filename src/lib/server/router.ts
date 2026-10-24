// Every API route in one table, served by the single catch-all route src/app/api/[...path]+api.ts.
// EAS Hosting (Cloudflare Workers) loads each +api file as its own bundle with its own copy of every
// library; 42 of them came to ~53 MB and risked "Script startup exceeded CPU time limit". One bundle
// loads them once. A handler lives in src/lib/server/routes/<path>.ts, where [id] is a parameter, and
// router.test.ts checks each file is in this table.

import { withRequestDatabase } from "@/db";

import { error } from "./http";
import { matchRoute, type RouteTable } from "./route-match";
import * as appVersion from "./routes/app-version";
import * as assistant from "./routes/assistant";
import * as assistantActionsId from "./routes/assistant/actions/[id]";
import * as assistantConversations from "./routes/assistant/conversations";
import * as assistantConversationsId from "./routes/assistant/conversations/[id]";
import * as assistantMessages from "./routes/assistant/messages";
import * as billingSync from "./routes/billing/sync";
import * as events from "./routes/events";
import * as faceModels from "./routes/face-models";
import * as health from "./routes/health";
import * as inngest from "./routes/inngest";
import * as me from "./routes/me";
import * as meDisclaimer from "./routes/me/disclaimer";
import * as meFaceModel from "./routes/me/face-model";
import * as meFreeSimulation from "./routes/me/free-simulation";
import * as meSimulationAllowance from "./routes/me/simulation-allowance";
import * as notifications from "./routes/notifications";
import * as notificationsId from "./routes/notifications/[id]";
import * as productScans from "./routes/product-scans";
import * as productScansId from "./routes/product-scans/[id]";
import * as productScansIdLabel from "./routes/product-scans/[id]/label";
import * as productScansIdManual from "./routes/product-scans/[id]/manual";
import * as productScansIdRelevance from "./routes/product-scans/[id]/relevance";
import * as pushDevices from "./routes/push-devices";
import * as report from "./routes/report";
import * as routines from "./routes/routines";
import * as routinesId from "./routes/routines/[id]";
import * as routinesIdTasks from "./routes/routines/[id]/tasks";
import * as simulations from "./routes/simulations";
import * as simulationsId from "./routes/simulations/[id]";
import * as simulationsIdInsights from "./routes/simulations/[id]/insights";
import * as simulationsIdNotify from "./routes/simulations/[id]/notify";
import * as simulationsIdRetry from "./routes/simulations/[id]/retry";
import * as simulationsIdRoutineStep from "./routes/simulations/[id]/routine-step";
import * as simulationsIdUnlock from "./routes/simulations/[id]/unlock";
import * as skinProfiles from "./routes/skin-profiles";
import * as skinProfilesId from "./routes/skin-profiles/[id]";
import * as skinProfilesIdConfirm from "./routes/skin-profiles/[id]/confirm";
import * as skinProfilesLatest from "./routes/skin-profiles/latest";
import * as uploadsAuth from "./routes/uploads/auth";
import * as webhooksClerk from "./routes/webhooks/clerk";
import * as webhooksRevenuecat from "./routes/webhooks/revenuecat";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Method = (typeof METHODS)[number];
type Handler = (request: Request, params: Record<string, string>) => Response | Promise<Response>;
type RouteModule = Partial<Record<Method, Handler>>;

export const routes: RouteTable<RouteModule> = [
  ["app-version", appVersion],
  ["assistant", assistant],
  ["assistant/actions/:id", assistantActionsId],
  ["assistant/conversations", assistantConversations],
  ["assistant/conversations/:id", assistantConversationsId],
  ["assistant/messages", assistantMessages],
  ["billing/sync", billingSync],
  ["events", events],
  ["face-models", faceModels],
  ["health", health],
  ["inngest", inngest],
  ["me", me],
  ["me/disclaimer", meDisclaimer],
  ["me/face-model", meFaceModel],
  ["me/free-simulation", meFreeSimulation],
  ["me/simulation-allowance", meSimulationAllowance],
  ["notifications", notifications],
  ["notifications/:id", notificationsId],
  ["product-scans", productScans],
  ["product-scans/:id", productScansId],
  ["product-scans/:id/label", productScansIdLabel],
  ["product-scans/:id/manual", productScansIdManual],
  ["product-scans/:id/relevance", productScansIdRelevance],
  ["push-devices", pushDevices],
  ["report", report],
  ["routines", routines],
  ["routines/:id", routinesId],
  ["routines/:id/tasks", routinesIdTasks],
  ["simulations", simulations],
  ["simulations/:id", simulationsId],
  ["simulations/:id/insights", simulationsIdInsights],
  ["simulations/:id/notify", simulationsIdNotify],
  ["simulations/:id/retry", simulationsIdRetry],
  ["simulations/:id/routine-step", simulationsIdRoutineStep],
  ["simulations/:id/unlock", simulationsIdUnlock],
  ["skin-profiles", skinProfiles],
  ["skin-profiles/:id", skinProfilesId],
  ["skin-profiles/:id/confirm", skinProfilesIdConfirm],
  ["skin-profiles/latest", skinProfilesLatest],
  ["uploads/auth", uploadsAuth],
  ["webhooks/clerk", webhooksClerk],
  ["webhooks/revenuecat", webhooksRevenuecat],
];

/** Serves `/api/<path>`: 404 for an unknown path, 405 (with Allow) for a method the route doesn't have. */
export function dispatch(request: Request) {
  const path = new URL(request.url).pathname.replace(/^\/api(\/|$)/, "");
  const match = matchRoute(routes, path);
  if (!match) return error("not_found", 404);
  const handler = match.module[request.method as Method];
  if (!handler) {
    const allow = METHODS.filter((method) => match.module[method]).join(", ");
    return Response.json({ error: "method_not_allowed" }, { status: 405, headers: { Allow: allow } });
  }
  return withSubrequestCount(path, () => withRequestDatabase(() => handler(request, match.params)));
}

// TEMPORARY diagnostic (2026-10-24): Cloudflare caps the network calls one request may make, and
// /api/skin-profiles hit "Too many subrequests". Counts every fetch during a request, by host, and
// logs them when the request fails or makes many. Approximate when requests overlap in a worker.
const realFetch = globalThis.fetch;
let counts: Record<string, number> | null = null;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  if (counts) {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const host = url.startsWith("http") ? new URL(url).host : "relative";
    counts[host] = (counts[host] ?? 0) + 1;
  }
  return realFetch(input, init);
}) as typeof fetch;

async function withSubrequestCount(path: string, run: () => Response | Promise<Response>) {
  const mine: Record<string, number> = {};
  counts = mine;
  let status = 500;
  try {
    const response = await run();
    status = response.status;
    return response;
  } finally {
    const total = Object.values(mine).reduce((a, b) => a + b, 0);
    if (status >= 500 || total > 20) console.warn(`[subrequests] ${path} ${status}: ${total} ${JSON.stringify(mine)}`);
    if (counts === mine) counts = null;
  }
}
