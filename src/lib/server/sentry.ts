// Server-only: import from API routes and Inngest functions, never from app screens.
//
// Sentry for the API routes and Inngest functions. They run in Node under `expo start` and in
// Cloudflare Workers on EAS Hosting, and Expo owns both entry points, so this sets up the
// runtime-neutral core client directly (events go out with fetch) instead of a runtime SDK.
// Every API route is bundled on its own: each bundle initializes once, on first import.
import {
  addConsoleInstrumentationHandler,
  captureException,
  captureFeedback,
  createStackParser,
  createTransport,
  dedupeIntegration,
  flush,
  functionToStringIntegration,
  inboundFiltersIntegration,
  linkedErrorsIntegration,
  logger,
  nodeStackLineParser,
  Scope,
  ServerRuntimeClient,
  setCurrentClient,
  startInactiveSpan,
} from "@sentry/core";

const DSN = process.env.SENTRY_DSN;
const ENVIRONMENT = process.env.SENTRY_ENVIRONMENT || (process.env.NODE_ENV === "production" ? "production" : "development");

let client: ServerRuntimeClient | null = null;

/**
 * One client per process. Under `expo start` every API route bundle, and every rebuild of one, is
 * evaluated in the same Node process with its own copy of this module and of @sentry/core. Each
 * copy creating a client and instrumenting console again stacked one more console wrapper per
 * rebuild (every console.warn then ran through all of them) until the dev server ran out of memory.
 */
const shared = globalThis as typeof globalThis & { __neemSentryClient?: ServerRuntimeClient };

function init() {
  if (client || !DSN) return;
  if (shared.__neemSentryClient) {
    // A later bundle: use the process's client; console is already instrumented.
    client = shared.__neemSentryClient;
    setCurrentClient(client);
    return;
  }
  client = new ServerRuntimeClient({
    dsn: DSN,
    environment: ENVIRONMENT,
    platform: "javascript",
    runtime: { name: "expo-server" },
    // AI spans are few and each one carries a cost: keep them all.
    tracesSampleRate: 1,
    enableLogs: true,
    // Users' skin descriptions and photos must never leave as default PII (see the app's Sentry setup).
    sendDefaultPii: false,
    stackParser: createStackParser(nodeStackLineParser()),
    integrations: [inboundFiltersIntegration(), functionToStringIntegration(), linkedErrorsIntegration(), dedupeIntegration()],
    transport: (options) =>
      createTransport(options, async (request) => {
        const response = await fetch(options.url, { method: "POST", body: request.body as BodyInit, headers: options.headers });
        return { statusCode: response.status, headers: { "retry-after": response.headers.get("retry-after"), "x-sentry-rate-limits": response.headers.get("x-sentry-rate-limits") } };
      }),
  });
  shared.__neemSentryClient = client;
  setCurrentClient(client);
  client.init();

  // Every console.warn/error becomes a Sentry log, and an Error logged with console.error (failed
  // Inngest steps, webhooks, routes that catch and log) becomes an issue, in one place.
  addConsoleInstrumentationHandler(({ level, args }) => {
    if (level !== "warn" && level !== "error") return;
    const message = args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === "string" ? a : safeJson(a))).join(" ");
    if (level === "warn") logger.warn(message);
    else logger.error(message);
    const error = args.find((a): a is Error => a instanceof Error);
    if (level === "error" && error) captureException(error, { extra: { log: message } });
  });
}

function safeJson(value: unknown) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

init();

/**
 * An error the server handled but should be seen (e.g. a payment that couldn't be synced), with
 * tags to find it. Waits briefly for the event to be sent: a worker may stop once the response goes.
 */
export async function reportServerError(error: unknown, context: { area: string; userId?: string; extra?: Record<string, unknown> }) {
  if (!client) return;
  captureException(error, { tags: { area: context.area }, user: context.userId ? { id: context.userId } : undefined, extra: context.extra });
  await flush(2000);
}

/** Something a person reported on the website (PLAN.md 7.11), as Sentry user feedback. The app sends its own. */
export async function sendFeedback({ message, source, userId, tags }: { message: string; source: string; userId: string | null; tags: Record<string, string> }) {
  if (!client) return;
  const scope = new Scope();
  scope.setClient(client);
  if (userId) scope.setUser({ id: userId });
  captureFeedback({ message, source, tags }, {}, scope);
  await flush(2000);
}

/** A structured log line in Sentry Logs (e.g. billing events), with searchable attributes. */
export function serverLog(
  level: "info" | "warn" | "error",
  message: string,
  attributes: Record<string, string | number | boolean | null | undefined> = {},
) {
  if (!client) return;
  const defined = Object.fromEntries(Object.entries(attributes).filter(([, v]) => v !== null && v !== undefined)) as Record<string, string | number | boolean>;
  if (level === "info") logger.info(message, defined);
  else if (level === "warn") logger.warn(message, defined);
  else logger.error(message, defined);
}

// ---------- AI calls: one span each, with tokens and cost, for Sentry's AI monitoring ----------

/** USD per 1M tokens, from OpenAI's pricing page (developers.openai.com/api/docs/pricing), October 2026. */
const PRICES: Record<string, { input: number; cachedInput?: number; output: number; imageInput?: number }> = {
  "gpt-6.1-sol": { input: 2, cachedInput: 0.1, output: 10 },
  "gpt-6-astra": { input: 10, cachedInput: 1, output: 50 },
  // Image models: text input, image input, and image output (the generated picture) priced apart.
  "gpt-image-2.5-sunburst": { input: 5, imageInput: 8, output: 30 },
  "gpt-image-2": { input: 2.5, imageInput: 4, output: 15 },
};

export type AiUsage = {
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
  input_tokens_details?: { cached_tokens?: number; text_tokens?: number; image_tokens?: number };
  output_tokens_details?: { reasoning_tokens?: number };
} | null;

/** The call's cost in USD, or null for a model without a known price. */
export function aiCost(model: string, usage: AiUsage) {
  const price = PRICES[model];
  if (!price || !usage) return null;
  const input = usage.input_tokens ?? 0;
  const output = usage.output_tokens ?? 0;
  const cached = usage.input_tokens_details?.cached_tokens ?? 0;
  const images = usage.input_tokens_details?.image_tokens ?? 0;
  const text = usage.input_tokens_details?.text_tokens ?? input - images;
  const inputCost =
    price.imageInput !== undefined
      ? (text * price.input + images * price.imageInput) / 1e6
      : ((input - cached) * price.input + cached * (price.cachedInput ?? price.input)) / 1e6;
  const outputCost = (output * price.output) / 1e6;
  return { input: inputCost, output: outputCost, total: inputCost + outputCost };
}

/**
 * The call's cost for the daily budget (ai-costs.ts). A model missing from the price list counts at
 * the dearest price we know: guessing too high pauses early, counting nothing would never pause.
 */
export function budgetCost(model: string, usage: AiUsage) {
  const known = aiCost(model, usage);
  if (known) return known.total;
  return Math.max(...Object.keys(PRICES).map((name) => aiCost(name, usage)?.total ?? 0));
}

type CostRecorder = (call: { task: string; model: string; costUsd: number }) => Promise<void>;
let recordCost: CostRecorder | null = null;

/** Where each AI call's cost is kept. Set by the router, so this file (and its tests) needs no database. */
export function setAiCostRecorder(recorder: CostRecorder) {
  recordCost = recorder;
}

/** Never fails the call it counts, and never holds it for long. */
async function countCost(call: { task: string; model: string }, usage: AiUsage) {
  if (!recordCost) return;
  const recorded = recordCost({ task: call.task, model: call.model, costUsd: budgetCost(call.model, usage) }).catch((err) =>
    console.error("An AI call's cost was not recorded:", err instanceof Error ? err.message : err),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([recorded, new Promise<void>((resolve) => (timer = setTimeout(resolve, 2000)))]);
  clearTimeout(timer);
}

/**
 * Runs one OpenAI call inside a gen_ai span (op `gen_ai.{operation}`), then records the tokens and
 * the cost we computed, so Sentry's AI dashboards show spend per model, task and user. `run`
 * returns the result and its usage. Images are a "generate_content" call: Sentry doesn't price
 * them itself, the cost attributes do. The cost also counts toward the day's budget, with or without
 * Sentry.
 */
export async function aiSpan<T>(
  call: { operation: "chat" | "generate_content"; model: string; task: string; userId?: string },
  run: () => Promise<{ result: T; usage: AiUsage; responseModel?: string }>,
): Promise<T> {
  if (!client) {
    const { result, usage } = await run();
    await countCost(call, usage);
    return result;
  }
  const span = startInactiveSpan({
    name: `${call.operation} ${call.model}`,
    op: `gen_ai.${call.operation}`,
    forceTransaction: true,
    attributes: {
      "gen_ai.operation.name": call.operation,
      "gen_ai.provider.name": "openai",
      "gen_ai.request.model": call.model,
      "gen_ai.agent.name": "neem",
      "gen_ai.pipeline.name": call.task,
      ...(call.userId && { "user.id": call.userId }),
    },
  });
  try {
    const { result, usage, responseModel } = await run();
    span.setAttributes({
      "gen_ai.response.model": responseModel ?? call.model,
      "gen_ai.usage.input_tokens": usage?.input_tokens,
      "gen_ai.usage.output_tokens": usage?.output_tokens,
      "gen_ai.usage.total_tokens": usage?.total_tokens ?? (usage ? (usage.input_tokens ?? 0) + (usage.output_tokens ?? 0) : undefined),
      "gen_ai.usage.cache_read.input_tokens": usage?.input_tokens_details?.cached_tokens,
      "gen_ai.usage.reasoning.output_tokens": usage?.output_tokens_details?.reasoning_tokens,
    });
    const cost = aiCost(call.model, usage);
    if (cost) {
      span.setAttributes({ "gen_ai.cost.input_tokens": cost.input, "gen_ai.cost.output_tokens": cost.output, "gen_ai.cost.total_tokens": cost.total });
    }
    span.setStatus({ code: 1 });
    await countCost(call, usage);
    return result;
  } catch (err) {
    span.setStatus({ code: 2, message: err instanceof Error ? err.message : "error" });
    throw err;
  } finally {
    span.end();
    // Sent before the step moves on: a worker may stop once its response is written.
    await flush(2000);
  }
}
