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
 * Both tiers get the best settings (above), so a Plus timeline looks like the face model's own
 * photo, as the free one does. Plus used GPT Image 2 at medium to save on three paid days; its
 * Day 90 came out with a painted, crackled skin texture over the photo's pores (and Day 30 and 60,
 * blended from it, carried it). Only Day 90 is generated now (Day 30 and 60 are blended steps), so
 * Sunburst high costs a Plus timeline less than the three GPT Image 2 days did. Kept as two tiers
 * (frozen per simulation) so each can be tuned on its own. Same size for both, so the frames line
 * up with Day 0 and the zoomed checks crop the same regions.
 */
export const IMAGE_TIERS: Record<ImageTier, ImageSettings> = {
  free: { model: IMAGE_MODEL, quality: IMAGE_QUALITY, size: IMAGE_SIZE },
  plus: {
    model: process.env.OPENAI_PLUS_IMAGE_MODEL || IMAGE_MODEL,
    quality: process.env.OPENAI_PLUS_IMAGE_QUALITY || IMAGE_QUALITY,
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
    if (code === "insufficient_quota" || code === "credit_balance_exhausted") return new ProviderError(message, "rejected", false);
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
  /**
   * Partial images to stream while the edit is made (0–3), each handed to `onPartial` as it
   * arrives. Measured on Sunburst high: the first of 2 came at a third of the edit's time, for
   * about 170 more output tokens. 0 (the default) is a plain request.
   */
  partialImages?: number;
  /** Each partial image as OpenAI sent it: base64 text, never decoded here (see `cutImage`). */
  onPartial?: (imageBase64: string, index: number) => void;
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
export function imageEditForm({ image, guides = [], prompt, model = IMAGE_MODEL, quality = IMAGE_QUALITY, size = IMAGE_SIZE, partialImages = 0 }: ImageEditRequest) {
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
  if (partialImages > 0) {
    form.append("stream", "true");
    form.append("partial_images", String(partialImages));
  }
  return form;
}

// EAS Hosting's free plan gives a request 10 ms of CPU. An image is several MB of base64 text, so
// it's never parsed or decoded here: its text is cut out of the JSON with a native search, the
// small rest is parsed, and the base64 goes to ImageKit as is.
const IMAGE_KEY = '"b64_json"';

/** The JSON text with its image cut out, and that image's base64 (if it had one). */
export function cutImage(json: string): { rest: string; b64: string | undefined } {
  const at = json.indexOf(IMAGE_KEY);
  if (at < 0) return { rest: json, b64: undefined };
  // The streamed events are compact, the plain response is pretty-printed: `"b64_json": "…"`.
  let start = at + IMAGE_KEY.length;
  while (start < json.length && json[start] !== '"') {
    if (!/[\s:]/.test(json[start])) return { rest: json, b64: undefined }; // null, not a string
    start++;
  }
  start++;
  const end = json.indexOf('"', start);
  if (end < 0) throw new ProviderError("OpenAI sent an unreadable image", "bad_output", true);
  const raw = json.slice(start, end);
  // JSON may escape "/" as "\/"; base64 has no other character that needs escaping.
  return { rest: `${json.slice(0, at)}"b64_json":null${json.slice(end + 1)}`, b64: raw.includes("\\") ? raw.replace(/\\\//g, "/") : raw };
}

type EditEvent = { type?: string; b64?: string; partial_image_index?: number; usage?: Usage };

function parseEditEvent(data: string): EditEvent {
  const { rest, b64 } = cutImage(data);
  try {
    const event = JSON.parse(rest) as Omit<EditEvent, "b64">;
    return { ...event, b64 };
  } catch {
    throw new ProviderError("OpenAI sent an unreadable event", "bad_output", true);
  }
}

/**
 * The streamed edit's server-sent events, one at a time. Chunks are collected and joined once per
 * event (re-scanning one growing buffer for every chunk costs CPU per MB, quadratically).
 */
async function* editEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<EditEvent> {
  const decoder = new TextDecoder();
  let parts: string[] = [];
  let carry = "";
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    let text = carry + decoder.decode(chunk, { stream: true });
    carry = "";
    let end;
    while ((end = text.indexOf("\n\n")) >= 0) {
      parts.push(text.slice(0, end));
      const raw = parts.join("");
      parts = [];
      text = text.slice(end + 2);
      const data = raw
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("");
      if (data) yield parseEditEvent(data);
    }
    // A "\n\n" split across two chunks: keep the trailing newline for the next one.
    if (text.endsWith("\n")) {
      carry = "\n";
      text = text.slice(0, -1);
    }
    if (text) parts.push(text);
  }
}

/** Reads a streamed edit: partials go to `onPartial`, the completed image is returned. */
async function streamedEdit(response: Response, onPartial: ImageEditRequest["onPartial"]) {
  if (!response.body) throw new ProviderError("OpenAI returned no stream", "bad_output", true);
  try {
    for await (const event of editEvents(response.body)) {
      if (event.type === "error") throw new ProviderError("OpenAI stream failed", "unavailable", true);
      if (event.type?.endsWith("partial_image") && event.b64) onPartial?.(event.b64, event.partial_image_index ?? 0);
      if (event.type?.endsWith("completed")) return { b64: event.b64, usage: event.usage ?? null };
    }
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    // The request's timeout covers the whole stream; a connection dropped mid-way is worth a retry.
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new ProviderError("OpenAI request timed out", "timeout", true);
    }
    throw new ProviderError(`OpenAI stream broke: ${describe(err)}`, "unavailable", true);
  }
  return { b64: undefined, usage: null };
}

/** Edits the reference photo once and returns the new image as base64 (for `uploadPrivateFile`). */
export async function editImage(request: ImageEditRequest): Promise<{ imageBase64: string; usage: Usage; model: string }> {
  const model = request.model ?? IMAGE_MODEL;
  // Traced for Sentry's AI monitoring; images are priced by us (Sentry doesn't price them).
  return aiSpan({ operation: "generate_content", model, task: request.task ?? "image_edit" }, async () => {
    const response = await send(
      "https://api.openai.com/v1/images/edits",
      { method: "POST", headers: { Authorization: `Bearer ${apiKey()}` }, body: imageEditForm(request) },
      IMAGE_TIMEOUT_MS,
    );
    if (!response.ok) throw await providerErrorFrom(response);
    let b64: string | undefined;
    let usage: Usage;
    if ((request.partialImages ?? 0) > 0) {
      ({ b64, usage } = await streamedEdit(response, request.onPartial));
    } else {
      const { rest, b64: image } = cutImage(await response.text());
      b64 = image;
      try {
        usage = ((JSON.parse(rest) as { usage?: Usage }).usage ?? null) as Usage;
      } catch {
        throw new ProviderError("OpenAI returned unreadable JSON", "bad_output", true);
      }
    }
    if (!b64) throw new ProviderError("OpenAI returned no image", "bad_output", true);
    return { result: { imageBase64: b64, usage, model }, usage: usage as AiUsage };
  });
}
