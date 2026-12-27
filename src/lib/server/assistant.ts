// Server-only: import from API routes and Inngest functions, never from app screens.
// The Neem Assistant (Neem Plus): conversations, the model loop with tools, and confirmed actions.
import { randomUUID } from "node:crypto";

import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  type AssistantAction,
  assistantActions,
  assistantConversations,
  type AssistantMessage,
  assistantMessages,
  productScans,
  routines,
  simulations,
  skinProfiles,
  users,
} from "@/db/schema";
import { described } from "@/lib/server/skin-profiles";
import { inngest, routineUpdateRequested, simulationRequested } from "@/inngest/client";
import type {
  AssistantActionDto,
  AssistantActionInput,
  AssistantAttachmentDto,
  AssistantConversationDto,
  AssistantMessageDto,
  AssistantReplyDto,
  AssistantSavedConversationDto,
} from "@/lib/assistant-types";
import { canCompleteTask } from "@/lib/routine-schedule";
import {
  ASSISTANT_TOOLS,
  assistantInstructions,
  cleanReply,
  HISTORY_MESSAGES,
  historyInput,
  MAX_TOOL_CALLS,
  MAX_TOOL_ROUNDS,
  parseToolCall,
  toolOutput,
} from "@/lib/server/assistant-prompts";
import { ACTION_TTL_MS, confirmedProfile, runTool, type ToolContext } from "@/lib/server/assistant-tools";
import { getAppConfig, isPaused } from "@/lib/server/app-config";
import { hasPlus } from "@/lib/server/entitlements";
import type { ListingCard } from "@/lib/server/marketplace/catalog";
import { type Area, parseArea } from "@/shared/marketplace/area";
import { cardsForSlugs } from "@/lib/server/marketplace/favorites";
import { memberOrders } from "@/lib/server/marketplace/orders";
import { signedImageUrl } from "@/lib/server/imagekit";
import { functionCalls, outputText, ProviderError, type ResponseItem, toolTurn } from "@/lib/server/openai";
import { findRoutine, setTaskCompleted } from "@/lib/server/routines";
import { reportServerError, serverLog } from "@/lib/server/sentry";
import { createSimulation, plusAllowance } from "@/lib/server/simulations";
import type { Locale } from "@/lib/server/simulation-prompts";

/** A product's photo, when it has one (a listing without images has none). */
const imageOrNull = (path: string | null) => (path ? signedImageUrl(path, THUMB) : null);

/** Messages the app receives when it opens the conversation. */
const SHOWN_MESSAGES = 40;
/** Messages shown when a saved conversation is opened. */
const SAVED_MESSAGES = 300;
/** Longest name a saved conversation gets from the user's first message. */
const TITLE_LENGTH = 80;
/** A message still being answered: a resend within this window waits instead of answering twice. */
const ANSWERING_MS = 2 * 60 * 1000;
const THUMB = 256;

// ---- Conversations -----------------------------------------------------------------------------------

async function openConversation(userId: string) {
  const [row] = await db
    .select()
    .from(assistantConversations)
    .where(and(eq(assistantConversations.userId, userId), isNull(assistantConversations.archivedAt)))
    .orderBy(desc(assistantConversations.createdAt))
    .limit(1);
  return row ?? null;
}

async function ensureConversation(userId: string) {
  const open = await openConversation(userId);
  if (open) return open;
  const [row] = await db.insert(assistantConversations).values({ userId }).returning();
  return row;
}

/**
 * "Clear conversation": the open conversation leaves the screen; the next message starts another.
 * An unsaved one is deleted with its messages; a saved one is only archived, so it stays in
 * Saved conversations. Safe to repeat.
 */
export async function clearConversation(userId: string) {
  const open = await openConversation(userId);
  if (!open) return;
  if (open.savedAt) {
    await db.update(assistantConversations).set({ archivedAt: new Date(), updatedAt: new Date() }).where(eq(assistantConversations.id, open.id));
  } else {
    // Its messages and action records go with it (cascade); simulations it started stay in History.
    await db.delete(assistantConversations).where(and(eq(assistantConversations.id, open.id), eq(assistantConversations.userId, userId)));
  }
}

/** "Save conversation": keeps the open conversation in Saved conversations. Safe to repeat. */
export async function saveConversation(userId: string) {
  const open = await openConversation(userId);
  if (!open) return false;
  await db
    .update(assistantConversations)
    .set({ savedAt: sql`coalesce(${assistantConversations.savedAt}, now())`, updatedAt: new Date() })
    .where(eq(assistantConversations.id, open.id));
  return true;
}

const savedCount = (userId: string) =>
  db.$count(assistantConversations, and(eq(assistantConversations.userId, userId), isNotNull(assistantConversations.savedAt)));

/** The open conversation's latest messages, ready to show, with whether it (or any) is saved. */
export async function conversationDto(userId: string): Promise<AssistantConversationDto> {
  const [conversation, saved] = await Promise.all([openConversation(userId), savedCount(userId)]);
  if (!conversation) return { conversationId: null, messages: [], saved: false, savedCount: saved };
  const rows = await db
    .select()
    .from(assistantMessages)
    .where(eq(assistantMessages.conversationId, conversation.id))
    .orderBy(desc(assistantMessages.createdAt))
    .limit(SHOWN_MESSAGES);
  return {
    conversationId: conversation.id,
    messages: await toDtos(userId, rows.reverse()),
    saved: conversation.savedAt !== null,
    savedCount: saved,
  };
}

/** Saved conversations, latest saved first: their name and when they were saved. */
export async function listSavedConversations(userId: string): Promise<AssistantSavedConversationDto[]> {
  const rows = await db
    .select({ id: assistantConversations.id, title: assistantConversations.title, savedAt: assistantConversations.savedAt })
    .from(assistantConversations)
    .where(and(eq(assistantConversations.userId, userId), isNotNull(assistantConversations.savedAt)))
    .orderBy(desc(assistantConversations.savedAt))
    .limit(100);
  return rows.map((r) => ({ id: r.id, title: r.title, savedAt: r.savedAt!.toISOString() }));
}

/** One saved conversation with all its messages, or null when it isn't the user's or isn't saved. */
export async function savedConversation(userId: string, id: string) {
  const [conversation] = await db
    .select()
    .from(assistantConversations)
    .where(and(eq(assistantConversations.id, id), eq(assistantConversations.userId, userId), isNotNull(assistantConversations.savedAt)));
  if (!conversation) return null;
  const rows = await db
    .select()
    .from(assistantMessages)
    .where(eq(assistantMessages.conversationId, conversation.id))
    .orderBy(asc(assistantMessages.createdAt))
    .limit(SAVED_MESSAGES);
  return {
    id: conversation.id,
    title: conversation.title,
    savedAt: conversation.savedAt!.toISOString(),
    messages: await toDtos(userId, rows),
  };
}

/** Removes a saved conversation for good (an open one leaves the screen too). */
export async function deleteSavedConversation(userId: string, id: string) {
  await db
    .delete(assistantConversations)
    .where(and(eq(assistantConversations.id, id), eq(assistantConversations.userId, userId), isNotNull(assistantConversations.savedAt)));
}

// ---- What the app receives ------------------------------------------------------------------------------

const isLapsed = (action: Pick<AssistantAction, "status" | "createdAt">) =>
  action.status === "proposed" && Date.now() - action.createdAt.getTime() > ACTION_TTL_MS;

export function actionDto(action: AssistantAction): AssistantActionDto {
  return {
    id: action.id,
    kind: action.kind,
    status: isLapsed(action) ? "expired" : action.status,
    input: action.input,
    simulationId: action.result?.simulationId ?? null,
    errorCode: action.errorCode,
  };
}

/** Messages with their cards filled in from the current data (a deleted simulation's card is dropped). */
async function toDtos(userId: string, rows: AssistantMessage[]): Promise<AssistantMessageDto[]> {
  const all = rows.flatMap((r) => r.attachments);
  const actionIds = all.flatMap((a) => (a.type === "action" ? [a.actionId] : []));
  const simulationIds = all.flatMap((a) => (a.type === "simulation" ? [a.simulationId] : []));
  const scanIds = all.flatMap((a) => (a.type === "product" ? [a.scanId] : []));

  // Products for sale at today's price, grouped by the cities they were found for (nearly always one).
  const listings = all.flatMap((a) => (a.type === "listing" ? [a] : []));
  const listingCities = [...new Set(listings.map((a) => a.cityId))];

  const [actions, sims, scans, orders, listingGroups] = await Promise.all([
    actionIds.length
      ? db.select().from(assistantActions).where(and(eq(assistantActions.userId, userId), inArray(assistantActions.id, actionIds)))
      : [],
    simulationIds.length
      ? db
          .select({ sim: simulations, extraction: productScans.extraction, photo: productScans.frontImagePath })
          .from(simulations)
          .innerJoin(productScans, eq(productScans.id, simulations.productScanId))
          .where(and(eq(simulations.userId, userId), inArray(simulations.id, simulationIds)))
      : [],
    scanIds.length ? db.select().from(productScans).where(and(eq(productScans.userId, userId), inArray(productScans.id, scanIds))) : [],
    all.some((a) => a.type === "order") ? memberOrders(userId) : [],
    Promise.all(listingCities.map((cityId) => cardsForSlugs([...new Set(listings.filter((a) => a.cityId === cityId).map((a) => a.slug))], parseArea(cityId)))),
  ]);
  const listingOf = (slug: string, cityId: string | null): ListingCard | undefined => listingGroups[listingCities.indexOf(cityId)]?.find((card) => card.slug === slug);

  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    requestId: row.requestId,
    attachments: row.attachments.flatMap((a): AssistantAttachmentDto[] => {
      if (a.type === "scan_product" || a.type === "report") return [a];
      if (a.type === "action") {
        const action = actions.find((x) => x.id === a.actionId);
        return action ? [{ type: "action", action: actionDto(action) }] : [];
      }
      if (a.type === "simulation") {
        const found = sims.find((x) => x.sim.id === a.simulationId);
        if (!found) return [];
        const { sim, extraction, photo } = found;
        return [
          {
            type: "simulation",
            simulation: {
              id: sim.id,
              status: sim.status,
              productName: sim.productSnapshot?.name ?? extraction.name,
              productBrand: sim.productSnapshot?.brand ?? extraction.brand,
              imageUrl: imageOrNull(sim.productSnapshot ? sim.productSnapshot.imagePath : photo),
              savedAt: sim.savedAt?.toISOString() ?? null,
              createdAt: sim.createdAt.toISOString(),
            },
          },
        ];
      }
      // No longer for sale there: its card goes, like a deleted simulation's.
      if (a.type === "listing") {
        const listing = listingOf(a.slug, a.cityId);
        return listing ? [{ type: "listing", listing }] : [];
      }
      if (a.type === "order") {
        const order = orders.find((x) => x.number === a.number);
        return order ? [{ type: "order", order }] : [];
      }
      const scan = scans.find((x) => x.id === a.scanId);
      if (!scan) return [];
      return [
        {
          type: "product",
          product: {
            scanId: scan.id,
            name: scan.extraction.name,
            brand: scan.extraction.brand,
            category: scan.extraction.category,
            verified: scan.verified,
            imageUrl: imageOrNull(scan.frontImagePath),
          },
        },
      ];
    }),
  }));
}

// ---- Answering a message ----------------------------------------------------------------------------------

/** One line per action for the model's view of the history, e.g. "start a simulation of X". */
function actionLabel(input: AssistantActionInput) {
  const product = [input.productBrand, input.productName].filter(Boolean).join(" ") || "the product";
  switch (input.kind) {
    case "start_simulation":
      return `start a simulation of ${product}`;
    case "pause_routine":
      return `pause the ${product} routine`;
    case "resume_routine":
      return `resume the ${product} routine`;
    case "complete_task":
      return `tick the ${input.slot} ${product} task on ${input.date}`;
  }
}

async function accountSummary(userId: string) {
  const [[user], profiles, scans, routineCount, sims, allowance] = await Promise.all([
    db.select({ firstName: users.firstName }).from(users).where(eq(users.id, userId)),
    db.$count(skinProfiles, and(eq(skinProfiles.userId, userId), described, sql`${skinProfiles.confirmedAt} is not null`)),
    db.$count(productScans, and(eq(productScans.userId, userId), inArray(productScans.status, ["identified", "partial"]))),
    db.$count(routines, eq(routines.userId, userId)),
    db.$count(simulations, eq(simulations.userId, userId)),
    plusAllowance(userId).catch(() => null),
  ]);
  return { firstName: user?.firstName ?? null, hasProfile: profiles > 0, scans, routines: routineCount, simulations: sims, allowance };
}

type ReplyError = "plus_required" | "daily_limit" | "reply_in_progress" | "account_not_ready" | "ai_paused";

/**
 * Answers one user message. `requestId` makes it safe to resend: an answered message returns its
 * reply, and a failed one is answered again. Every fact comes from the user's own data through the
 * tools; offered actions wait on their cards for the user's confirmation.
 */
export async function replyTo(
  userId: string,
  input: { requestId: string; text: string; locale: Locale; today: string; area: Area },
): Promise<AssistantReplyDto | { error: ReplyError }> {
  const [existing] = await db
    .select()
    .from(assistantMessages)
    .where(and(eq(assistantMessages.userId, userId), eq(assistantMessages.requestId, input.requestId)));

  let message: AssistantMessage;
  if (existing) {
    const [answered] = await db.select().from(assistantMessages).where(eq(assistantMessages.replyTo, existing.id));
    if (answered) {
      const [m, r] = await toDtos(userId, [existing, answered]);
      return { conversationId: existing.conversationId, message: m, reply: r };
    }
    if (Date.now() - existing.createdAt.getTime() < ANSWERING_MS) return { error: "reply_in_progress" };
  }
  // Every answer is paid for: Neem Plus is checked now, whatever the app showed.
  if (!(await hasPlus(userId))) return { error: "plus_required" };
  // Switched off in app_config (an answer already given above still comes back).
  if (await isPaused("assistant")) return { error: "ai_paused" };
  if (existing) {
    message = existing;
  } else {
    const [user] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
    if (!user) return { error: "account_not_ready" };
    const sent = await db.$count(
      assistantMessages,
      and(eq(assistantMessages.userId, userId), eq(assistantMessages.role, "user"), gte(assistantMessages.createdAt, sql`now() - interval '1 day'`)),
    );
    if (sent >= (await getAppConfig()).assistantDailyMessages) return { error: "daily_limit" };
    const conversation = await ensureConversation(userId);
    const [row] = await db
      .insert(assistantMessages)
      .values({ conversationId: conversation.id, userId, role: "user", content: input.text, requestId: input.requestId })
      .onConflictDoNothing()
      .returning();
    // A concurrent copy of this request got there first and is being answered.
    if (!row) return { error: "reply_in_progress" };
    message = row;
    // The first message names the conversation (for the saved list).
    if (!conversation.title) {
      const title = input.text.length > TITLE_LENGTH ? `${input.text.slice(0, TITLE_LENGTH - 1).trimEnd()}…` : input.text;
      await db
        .update(assistantConversations)
        .set({ title })
        .where(and(eq(assistantConversations.id, conversation.id), isNull(assistantConversations.title)));
    }
  }

  // The account summary and the history are read side by side: both come before the first model call.
  const summary = accountSummary(userId);
  // Awaited below; this only keeps a failure here from going unhandled if the history read fails first.
  summary.catch(() => {});
  const history = await db
    .select()
    .from(assistantMessages)
    .where(and(eq(assistantMessages.conversationId, message.conversationId), lt(assistantMessages.createdAt, message.createdAt)))
    .orderBy(desc(assistantMessages.createdAt))
    .limit(HISTORY_MESSAGES);
  history.reverse();
  const offered = history.flatMap((m) => m.attachments.flatMap((a) => (a.type === "action" ? [a.actionId] : [])));
  const offeredActions = offered.length ? await db.select().from(assistantActions).where(inArray(assistantActions.id, offered)) : [];

  const ctx: ToolContext = {
    userId,
    locale: input.locale,
    today: input.today,
    area: input.area,
    conversationId: message.conversationId,
    messageId: randomUUID(),
    attachments: [],
  };
  const instructions = assistantInstructions({ locale: input.locale, today: input.today, ...(await summary) });
  const conversation: ResponseItem[] = [
    ...historyInput(
      history.map((m) => ({
        role: m.role,
        content: m.content,
        actions: m.attachments.flatMap((a) => {
          const action = a.type === "action" ? offeredActions.find((x) => x.id === a.actionId) : undefined;
          return action ? [{ label: actionLabel(action.input), status: actionDto(action).status }] : [];
        }),
      })),
    ),
    { role: "user", content: message.content },
  ];

  let text: string | null = null;
  let calls = 0;
  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS && text === null; round++) {
      const last = round === MAX_TOOL_ROUNDS - 1 || calls >= MAX_TOOL_CALLS;
      const turn = await toolTurn({
        task: "assistant",
        instructions,
        input: conversation,
        tools: ASSISTANT_TOOLS,
        toolChoice: last ? "none" : "auto",
        // Short answers: the lightest reasoning this model takes ("none" is refused), a tight output budget.
        effort: "low",
        maxOutputTokens: 600,
        userId,
      });
      conversation.push(...turn.output);
      const requested = functionCalls(turn.output);
      if (requested.length === 0 || last) {
        text = outputText(turn.output);
        break;
      }
      for (const call of requested) {
        calls++;
        const parsed = parseToolCall(call.name, call.arguments);
        const result = !parsed
          ? { error: "invalid_arguments" }
          : calls > MAX_TOOL_CALLS
            ? { error: "too_many_lookups", hint: "Answer with what you have." }
            : await runTool(ctx, parsed);
        conversation.push({ type: "function_call_output", call_id: call.callId, output: toolOutput(result) });
      }
    }
    if (!text) throw new ProviderError("The assistant returned no answer", "bad_output", true);
  } catch (err) {
    // Offers made during a failed turn were never shown: they lapse rather than linger.
    await db.update(assistantActions).set({ status: "expired", updatedAt: new Date() }).where(eq(assistantActions.messageId, ctx.messageId));
    throw err;
  }

  const [reply] = await db
    .insert(assistantMessages)
    .values({
      id: ctx.messageId,
      conversationId: message.conversationId,
      userId,
      role: "assistant",
      content: cleanReply(text, input.locale),
      replyTo: message.id,
      attachments: ctx.attachments,
    })
    .onConflictDoNothing({ target: assistantMessages.replyTo })
    .returning();
  await db.update(assistantConversations).set({ updatedAt: new Date() }).where(eq(assistantConversations.id, message.conversationId));

  let stored = reply;
  if (!stored) {
    // A concurrent retry of the same message answered first: keep that answer, drop these offers.
    await db.update(assistantActions).set({ status: "expired", updatedAt: new Date() }).where(eq(assistantActions.messageId, ctx.messageId));
    [stored] = await db.select().from(assistantMessages).where(eq(assistantMessages.replyTo, message.id));
  }
  serverLog("info", "Assistant replied", {
    area: "assistant",
    userId,
    toolCalls: calls,
    cards: ctx.attachments.length,
    actionsOffered: ctx.attachments.filter((a) => a.type === "action").length,
  });
  const [m, r] = await toDtos(userId, [message, stored]);
  return { conversationId: message.conversationId, message: m, reply: r };
}

// ---- Confirming an action ---------------------------------------------------------------------------------

type DecideError = "not_found" | "plus_required" | "expired";

/**
 * The user's answer on an action card. Confirming runs the app's own code path once (the action's
 * id is its request id), checking Plus, ownership and the current data again; repeating a decision
 * returns the action as it is. Cancelling only closes an open offer.
 */
export async function decideAction(
  userId: string,
  actionId: string,
  decision: "confirm" | "cancel",
  options: { locale: Locale; today: string },
): Promise<{ action: AssistantActionDto } | { error: DecideError }> {
  const [action] = await db.select().from(assistantActions).where(and(eq(assistantActions.id, actionId), eq(assistantActions.userId, userId)));
  if (!action) return { error: "not_found" };

  if (decision === "cancel") {
    const [cancelled] = await db
      .update(assistantActions)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(and(eq(assistantActions.id, action.id), eq(assistantActions.status, "proposed")))
      .returning();
    return { action: actionDto(cancelled ?? action) };
  }

  if (action.status !== "proposed" && action.status !== "failed") return { action: actionDto(action) };
  if (isLapsed(action)) {
    await db.update(assistantActions).set({ status: "expired", updatedAt: new Date() }).where(eq(assistantActions.id, action.id));
    return { error: "expired" };
  }
  if (!(await hasPlus(userId))) return { error: "plus_required" };

  // Claim it: of two simultaneous confirmations, only one runs.
  const [claimed] = await db
    .update(assistantActions)
    .set({ status: "running", errorCode: null, updatedAt: new Date() })
    .where(and(eq(assistantActions.id, action.id), inArray(assistantActions.status, ["proposed", "failed"])))
    .returning();
  if (!claimed) {
    const [current] = await db.select().from(assistantActions).where(eq(assistantActions.id, action.id));
    return { action: actionDto(current) };
  }

  let outcome: { status: "completed" | "failed"; errorCode?: string; simulationId?: string };
  try {
    outcome = await execute(userId, claimed, options);
  } catch (err) {
    await reportServerError(err, { area: "assistant", userId, extra: { kind: claimed.kind } });
    outcome = { status: "failed", errorCode: "server_error" };
  }
  const [done] = await db
    .update(assistantActions)
    .set({
      status: outcome.status,
      errorCode: outcome.errorCode ?? null,
      ...(outcome.simulationId && { result: { simulationId: outcome.simulationId } }),
      updatedAt: new Date(),
    })
    .where(eq(assistantActions.id, claimed.id))
    .returning();
  serverLog(outcome.status === "completed" ? "info" : "warn", "Assistant action", {
    area: "assistant",
    userId,
    kind: claimed.kind,
    status: outcome.status,
    errorCode: outcome.errorCode,
  });
  return { action: actionDto(done) };
}

async function execute(
  userId: string,
  action: AssistantAction,
  { locale, today }: { locale: Locale; today: string },
): Promise<{ status: "completed" | "failed"; errorCode?: string; simulationId?: string }> {
  const input = action.input;
  switch (input.kind) {
    case "start_simulation": {
      // The profile new simulations start from now (the same as the Scan tab would use).
      const profile = await confirmedProfile(userId);
      if (!profile) return { status: "failed", errorCode: "profile_not_confirmed" };
      const result = await createSimulation(userId, { requestId: action.id, skinProfileId: profile.id, productScanId: input.scanId, locale });
      if ("error" in result) return { status: "failed", errorCode: result.error, simulationId: result.simulationId };
      const { simulation } = result;
      // As POST /api/simulations: a repeated send is dropped by Inngest as the same event id.
      if (simulation.status === "queued") {
        await inngest.send(
          simulationRequested.create({ userId, simulationId: simulation.id, run: "initial" }, { id: `simulation-${simulation.id}-initial` }),
        );
      }
      return { status: "completed", simulationId: simulation.id };
    }
    case "pause_routine":
    case "resume_routine": {
      const routine = await findRoutine(userId, input.routineId);
      if (!routine) return { status: "failed", errorCode: "not_found" };
      const status = input.kind === "pause_routine" ? "paused" : "active";
      if (routine.status === status) return { status: "completed" };
      // As PATCH /api/routines/<id>: saved by the save-routine function, from the user's today.
      await inngest.send(
        routineUpdateRequested.create(
          { userId, requestId: action.id, routineId: routine.id, status: { status, on: today } },
          { id: `routine-update-${action.id}` },
        ),
      );
      return { status: "completed" };
    }
    case "complete_task": {
      const routine = await findRoutine(userId, input.routineId);
      if (!routine) return { status: "failed", errorCode: "not_found" };
      if (!canCompleteTask(routine, input.date, input.slot)) return { status: "failed", errorCode: "not_due" };
      await setTaskCompleted({ userId, routineId: routine.id, date: input.date, slot: input.slot, completed: true });
      return { status: "completed" };
    }
  }
}

