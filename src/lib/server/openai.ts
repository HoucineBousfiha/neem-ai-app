// Server-only: import from API routes and Inngest functions, never from app screens.
// Plain fetch against OpenAI's REST API (no SDK): structured text/vision answers through the
// Responses API, and image edits through the Images API.

import { type AiUsage, aiSpan } from "./sentry.ts";

/**
 * Image model for the timeline edits. GPT Image 2.5 ships as two models: Sunburst (positioned for
 * editing precision) and Flare (fast everyday generation). Identity-preserving skin edits need the
 * precision, so Sunburst is the default.
 */
export const IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.5-sunburst";
/**
 * low | medium | high | xhigh | max. High: in a side-by-side test on a freckled face model, medium
 * visibly softened freckles, lashes and pores (and Day 90, an edit of the generated Day 0, softened
 * twice), while high kept the original's detail. About 2× the time and 4× the image tokens of medium.
 */
export const IMAGE_QUALITY = process.env.OPENAI_IMAGE_QUALITY || "high";
/** Same aspect as the face references (1094×1438), in multiples of 16, so the frames line up with Day 0. */
export const IMAGE_SIZE = process.env.OPENAI_IMAGE_SIZE || "1024x1344";

/**
 * Who pays for a simulation's frames: the one free credit, or Neem Plus (many simulations a month).
 * The tier is chosen when the simulation is created and frozen on its row, so every frame of one
 * timeline (unlocked days and retries included) is made the same way. The app never sees it.
 */
export type ImageTier = "free" | "plus";

export type ImageSettings = { model: string; quality: string; size: string };

/**
 * The free simulation is the first impression, so it gets the best settings (above). Plus frames
 * (many simulations a month) use GPT Image 2 at medium quality: a fraction of the price per frame,
 * and about half the time of high. The frame check still holds every Plus frame to the same
 * identity and plan. Day 0 (personalize-face) stays on the free settings for everyone: it is made
 * once per face and profile, and every frame inherits its detail. Same size for both, so the
 * frames line up with Day 0 and the zoomed checks crop the same regions.
 */
export const IMAGE_TIERS: Record<ImageTier, ImageSettings> = {
  free: { model: IMAGE_MODEL, quality: IMAGE_QUALITY, size: IMAGE_SIZE },
  plus: {
    model: process.env.OPENAI_PLUS_IMAGE_MODEL || "gpt-image-2",
    quality: process.env.OPENAI_PLUS_IMAGE_QUALITY || "medium",
    size: IMAGE_SIZE,
  },
};
/**
 * Vision + structured output: skin parsing, label reading, relevance, summaries and the measuring
 * frame check. GPT-6.1 Sol is near the flagship's quality at a fifth of its price.
 */
export const TEXT_MODEL = process.env.OPENAI_TEXT_MODEL || "gpt-6.1-sol";
/** The once-per-photo inventory of a face reference: the flagship, since it runs only once and is cached. */
export const REFERENCE_MODEL = process.env.OPENAI_REFERENCE_MODEL || "gpt-6-astra";

const IMAGE_TIMEOUT_MS = 180_000;
const TEXT_TIMEOUT_MS = 120_000;

/**
 * A failed provider call. `retryable` errors (rate limits, timeouts, 5xx) are worth another try;
 * the others (refusals, invalid requests) would fail the same way again.
 */
export class ProviderError extends Error {
  // Plain fields, not parameter properties: Node's type stripping (the tests) can't run those.
  readonly code: ProviderErrorCode;
  readonly retryable: boolean;
  readonly retryAfterSeconds: number | null;

  constructor(message: string, code: ProviderErrorCode, retryable: boolean, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = "ProviderError";
    this.code = code;
    this.retryable = retryable;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export type ProviderErrorCode = "rate_limited" | "timeout" | "unavailable" | "refused" | "rejected" | "bad_output" | "not_configured";

function apiKey() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new ProviderError("OPENAI_API_KEY is not set", "not_configured", false);
  return key;
}

/** Maps an error response to a ProviderError, without echoing the request (it may hold user text). */
export async function providerErrorFrom(response: Response): Promise<ProviderError> {
  const body = (await response.json().catch(() => null)) as { error?: { code?: string; type?: string; message?: string } } | null;
  const code = body?.error?.code ?? body?.error?.type ?? "";
  const message = `OpenAI ${response.status}${code ? ` (${code})` : ""}`;
  if (response.status === 429) {
    const after = Number(response.headers.get("retry-after"));
    // Out of quota is a billing problem, not a busy moment: retrying won't help.
    if (code === "insufficient_quota") return new ProviderError(message, "rejected", false);
    return new ProviderError(message, "rate_limited", true, Number.isFinite(after) && after > 0 ? after : null);
  }
  if (response.status >= 500) return new ProviderError(message, "unavailable", true);
  if (/moderation|content_policy|safety/i.test(code) || /safety system|content policy/i.test(body?.error?.message ?? "")) {
    return new ProviderError(message, "refused", false);
  }
  return new ProviderError(message, "rejected", false);
}

/**
 * Node tries each of the host's addresses (IPv4 and IPv6) for only 250 ms by default before giving
 * up on it; on a slow network every attempt misses that, and fetch fails with ETIMEDOUT in about a
 * second without ever reaching OpenAI. Give each address a fair chance to connect. (Only where
 * Node's net module exists: elsewhere this does nothing.)
 */
const CONNECT_ATTEMPT_MS = 1500;
type NetModule = { setDefaultAutoSelectFamilyAttemptTimeout?: (ms: number) => void };
const getBuiltin = (process as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule;
(getBuiltin?.("node:net") as NetModule | undefined)?.setDefaultAutoSelectFamilyAttemptTimeout?.(CONNECT_ATTEMPT_MS);

/** Retries when the connection couldn't be opened, and how long to wait before each. */
export const CONNECT_RETRY_DELAYS_MS = [400, 1200];

type Cause = { code?: string; syscall?: string; errors?: Cause[] };

/**
 * The connection to OpenAI was never opened (name lookup or connect failed): the request didn't
 * leave this machine, so sending it again can't do, or bill, anything twice.
 */
export function failedToConnect(err: unknown) {
  const cause = (err as { cause?: Cause } | null)?.cause;
  if (!cause) return false;
  const opening = (c: Cause) => c.syscall === "connect" || c.syscall === "getaddrinfo" || c.code === "UND_ERR_CONNECT_TIMEOUT";
  return opening(cause) || (Array.isArray(cause.errors) && cause.errors.length > 0 && cause.errors.every(opening));
}

/** "fetch failed (ETIMEDOUT)": the message alone can be empty, the code says what happened. */
function describe(err: unknown) {
  const message = err instanceof Error && err.message ? err.message : "network error";
  const code = (err as { cause?: Cause } | null)?.cause?.code;
  return code ? `${message} (${code})` : message;
}

async function send(url: string, init: RequestInit, timeoutMs: number) {
  for (let attempt = 0; ; attempt++) {
    try {
      // `connectTimeout`: in development, `expo start` replaces fetch with fetch-nodeshim, which
      // otherwise gives up after 30 s without response headers. An image edit sends nothing back
      // for a minute or more, so it always "timed out" there. Other fetches ignore the option.
      const options = { ...init, signal: AbortSignal.timeout(timeoutMs), connectTimeout: timeoutMs } as RequestInit;
      return await fetch(url, options);
    } catch (err) {
      if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
        throw new ProviderError("OpenAI request timed out", "timeout", true);
      }
      const delay = CONNECT_RETRY_DELAYS_MS[attempt];
      if (delay !== undefined && failedToConnect(err)) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw new ProviderError(`OpenAI request failed: ${describe(err)}`, "unavailable", true);
    }
  }
}

export type InputContent =
  | { type: "input_text"; text: string }
  | { type: "input_image"; image_url: string; detail?: "low" | "high" | "auto" };

export type Usage = { input_tokens?: number; output_tokens?: number; total_tokens?: number } | null;

/** The JSON text of a Responses API answer (the REST API has no `output_text` shortcut). */
export function responseText(body: unknown): string | null {
  const output = (body as { output?: unknown[] } | null)?.output;
  if (!Array.isArray(output)) return null;
  for (const item of output) {
    const message = item as { type?: string; content?: { type?: string; text?: string; refusal?: string }[] };
    if (message.type !== "message" || !Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (part.type === "refusal") throw new ProviderError("The model refused", "refused", false);
      if (part.type === "output_text" && typeof part.text === "string") return part.text;
    }
  }
  return null;
}

/**
 * One structured answer: `schema` is a strict JSON schema, and the parsed JSON is returned
 * unvalidated (callers validate it with their own parser before using any of it).
 */
export async function structuredResponse({
  name,
  instructions,
  content,
  schema,
  model = TEXT_MODEL,
  effort = "low",
}: {
  name: string;
  instructions: string;
  content: InputContent[];
  schema: Record<string, unknown>;
  model?: string;
  /** Reasoning effort: "low" for routine reads, higher for the careful one-off ones. */
  effort?: "none" | "low" | "medium" | "high";
}): Promise<{ json: unknown; usage: Usage; model: string }> {
  // Traced for Sentry's AI monitoring: model, tokens and cost per task (`name` is the task).
  return aiSpan({ operation: "chat", model, task: name }, async () => {
    const response = await send(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          instructions,
          input: [{ role: "user", content }],
          reasoning: { effort },
          // Nothing to keep on OpenAI's side: every request carries its own context.
          store: false,
          text: { format: { type: "json_schema", name, strict: true, schema } },
        }),
      },
      TEXT_TIMEOUT_MS,
    );
    if (!response.ok) throw await providerErrorFrom(response);
    const body = await response.json();
    const text = responseText(body);
    if (!text) throw new ProviderError("OpenAI returned no text", "bad_output", true);
    const usage = (body as { usage?: AiUsage }).usage ?? null;
    const responseModel = (body as { model?: string }).model;
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new ProviderError("OpenAI returned invalid JSON", "bad_output", true);
    }
    return { result: { json, usage: usage as Usage, model }, usage, responseModel };
  });
}

// ---- Tool calling (the Neem Assistant) ------------------------------------------------------------------

/** A function the model may call: `parameters` is a strict JSON schema. */
export type FunctionTool = { name: string; description: string; parameters: Record<string, unknown> };

/** One item of a Responses API conversation (messages, function calls and their outputs, reasoning). */
export type ResponseItem = Record<string, unknown>;

export type FunctionCall = { callId: string; name: string; arguments: string };

/** The function calls in a Responses API answer, in order. */
export function functionCalls(output: ResponseItem[]): FunctionCall[] {
  return output
    .filter((item) => item.type === "function_call" && typeof item.call_id === "string" && typeof item.name === "string")
    .map((item) => ({ callId: item.call_id as string, name: item.name as string, arguments: typeof item.arguments === "string" ? item.arguments : "{}" }));
}

/** The answer's visible text (every output_text part, joined); null when there is none. */
export function outputText(output: ResponseItem[]): string | null {
  const parts: string[] = [];
  for (const item of output) {
    const content = (item as { type?: string; content?: { type?: string; text?: string }[] }).content;
    if (item.type !== "message" || !Array.isArray(content)) continue;
    for (const part of content) {
      if (part.type === "refusal") throw new ProviderError("The model refused", "refused", false);
      if (part.type === "output_text" && typeof part.text === "string") parts.push(part.text);
    }
  }
  const text = parts.join("\n").trim();
  return text ? text : null;
}

/**
 * One model turn with tools: the conversation so far in, the model's output items out (text and/or
 * function calls). Nothing is stored at OpenAI (`store: false`); the reasoning comes back encrypted
 * so the next turn can carry it. `toolChoice: "none"` forces a written answer.
 */
export async function toolTurn({
  task,
  instructions,
  input,
  tools,
  toolChoice = "auto",
  model = TEXT_MODEL,
  effort = "low",
  maxOutputTokens = 1600,
  userId,
}: {
  task: string;
  instructions: string;
  input: ResponseItem[];
  tools: FunctionTool[];
  toolChoice?: "auto" | "none";
  model?: string;
  effort?: "none" | "low" | "medium" | "high";
  maxOutputTokens?: number;
  userId?: string;
}): Promise<{ output: ResponseItem[]; usage: Usage }> {
  return aiSpan({ operation: "chat", model, task, userId }, async () => {
    const response = await send(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          instructions,
          input,
          tools: tools.map((tool) => ({ type: "function", strict: true, ...tool })),
          tool_choice: toolChoice,
          parallel_tool_calls: true,
          reasoning: { effort },
          max_output_tokens: maxOutputTokens,
          store: false,
          include: ["reasoning.encrypted_content"],
        }),
      },
      TEXT_TIMEOUT_MS,
    );
    if (!response.ok) throw await providerErrorFrom(response);
    const body = (await response.json()) as { output?: ResponseItem[]; usage?: AiUsage; model?: string };
    const output = Array.isArray(body.output) ? body.output : [];
    const usage = body.usage ?? null;
    return { result: { output, usage: usage as Usage }, usage, responseModel: body.model };
  });
}

/**
 * No mask: in live tests GPT Image 2.5 Sunburst filled the masked face area with solid black (both
 * with a plain mask and with one carrying the photo's own pixels), while the same edit without a
 * mask kept the person, pose, hair, lighting and background intact. The prompt names the areas.
 */
export type ImageEditRequest = {
  /** What the edit is for, shown in Sentry's AI monitoring (e.g. "day0", "frame"). */
  task?: string;
  /** The untouched reference photo (PNG): the image that is edited. */
  image: Uint8Array;
  /** Further images the prompt refers to ("image 2"…), e.g. the timeline's Day 90; never edited. */
  guides?: Uint8Array[];
  prompt: string;
  model?: string;
  quality?: string;
  size?: string;
};

/**
 * Edit inputs travel as the original, lossless file (EDIT_INPUT): every bit of detail the model gets
 * is detail it can keep, and the frames are edits of edits. JPEG inputs are accepted too.
 */
export const EDIT_INPUT = "orig-true";

const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8;

/** Adds one input image, typed by its bytes (JPEG or PNG). */
function appendImage(form: FormData, bytes: Uint8Array, name: string) {
  const jpeg = isJpeg(bytes);
  form.append("image[]", new Blob([bytes as BlobPart], { type: jpeg ? "image/jpeg" : "image/png" }), `${name}.${jpeg ? "jpg" : "png"}`);
}

/** The multipart body of an image edit; separate so tests can check exactly what is sent. */
export function imageEditForm({ image, guides = [], prompt, model = IMAGE_MODEL, quality = IMAGE_QUALITY, size = IMAGE_SIZE }: ImageEditRequest) {
  const form = new FormData();
  form.append("model", model);
  appendImage(form, image, "reference");
  guides.forEach((guide, i) => appendImage(form, guide, `guide-${i + 2}`));
  form.append("prompt", prompt);
  form.append("n", "1");
  form.append("size", size);
  form.append("quality", quality);
  form.append("output_format", "png");
  form.append("background", "opaque");
  return form;
}

/** Edits the reference photo once and returns the new image's bytes. */
export async function editImage(request: ImageEditRequest): Promise<{ image: Uint8Array; usage: Usage; model: string }> {
  const model = request.model ?? IMAGE_MODEL;
  // Traced for Sentry's AI monitoring; images are priced by us (Sentry doesn't price them).
  return aiSpan({ operation: "generate_content", model, task: request.task ?? "image_edit" }, async () => {
    const response = await send(
      "https://api.openai.com/v1/images/edits",
      { method: "POST", headers: { Authorization: `Bearer ${apiKey()}` }, body: imageEditForm(request) },
      IMAGE_TIMEOUT_MS,
    );
    if (!response.ok) throw await providerErrorFrom(response);
    const body = (await response.json()) as { data?: { b64_json?: string }[]; usage?: Usage };
    const b64 = body.data?.[0]?.b64_json;
    if (!b64) throw new ProviderError("OpenAI returned no image", "bad_output", true);
    const usage = (body.usage ?? null) as AiUsage;
    return { result: { image: Uint8Array.from(Buffer.from(b64, "base64")), usage: body.usage ?? null, model }, usage };
  });
}
