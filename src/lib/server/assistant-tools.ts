// Server-only: import from API routes and Inngest functions, never from app screens.
// The Neem Assistant's tools. Reads are scoped to the signed-in user and return only what the
// question needs; "propose" tools record an action for the user to confirm and never act themselves.
import { and, desc, eq, inArray, isNotNull, ne } from "drizzle-orm";

import { db } from "@/db";
import { described } from "@/lib/server/skin-profiles";
import { assistantActions, catalogProducts, faceModels, productScans, simulationFrames, simulations, skinProfiles, users } from "@/db/schema";
import type { AssistantActionInput, AssistantAttachment } from "@/lib/assistant-types";
import { normalizedProductKey } from "@/lib/product-analysis";
import { addDays, canCompleteTask, dueTasks, isUuid, routineWeekdays } from "@/lib/routine-schedule";
import { isPaused } from "@/lib/server/app-config";
import { MAX_ATTACHMENTS, MAX_LISTINGS, type ToolCall, untilWords } from "@/lib/server/assistant-prompts";
import { memberOrders, orderDetail } from "@/lib/server/marketplace/orders";
import { normalizeQuery, runSearch } from "@/lib/server/marketplace/search-read";
import { canSimulate, findScan } from "@/lib/server/product-scans";
import { findRoutine, listCompletions, listRoutines } from "@/lib/server/routines";
import { findSimulation, plusAllowance } from "@/lib/server/simulations";
import type { Locale } from "@/lib/server/simulation-prompts";
import { formatMad, type OrderStatus } from "@/shared/marketplace";
import { type Area, writeArea } from "@/shared/marketplace/area";

export type ToolContext = {
  userId: string;
  locale: Locale;
  /** The user's local day (YYYY-MM-DD). */
  today: string;
  /** The cities whose products they look at, and where their orders go (picked in the app). */
  area: Area;
  conversationId: string;
  /** The id the reply will be stored under: actions offered in it point to it. */
  messageId: string;
  /** Cards the reply will carry, in the order they were found. */
  attachments: AssistantAttachment[];
};

const ACTIVE = ["queued", "planning", "generating"] as const;
const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const clock = (minutes: number | null) =>
  minutes === null ? null : `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const day = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Adds a card once, and says whether the reply shows it. Action cards always fit; products for sale
 * stop at MAX_LISTINGS, and the other cards together at MAX_ATTACHMENTS.
 */
function attach(ctx: ToolContext, attachment: AssistantAttachment) {
  const key = JSON.stringify(attachment);
  if (ctx.attachments.some((a) => JSON.stringify(a) === key)) return true;
  if (attachment.type === "listing") {
    if (ctx.attachments.filter((a) => a.type === "listing").length >= MAX_LISTINGS) return false;
  } else if (attachment.type !== "action" && ctx.attachments.filter((a) => a.type !== "action" && a.type !== "listing").length >= MAX_ATTACHMENTS) {
    return false;
  }
  ctx.attachments.push(attachment);
  return true;
}

/** The latest confirmed skin profile: what new simulations start from. No side effects (unlike its DTO). */
export async function confirmedProfile(userId: string) {
  const [row] = await db
    .select()
    .from(skinProfiles)
    .where(and(eq(skinProfiles.userId, userId), described, isNotNull(skinProfiles.confirmedAt)))
    .orderBy(desc(skinProfiles.confirmedAt))
    .limit(1);
  return row ?? null;
}

async function faceModelOf(userId: string, profileFace: string | null) {
  const [user] = await db.select({ faceModelId: users.faceModelId }).from(users).where(eq(users.id, userId));
  const faceId = user?.faceModelId ?? profileFace;
  if (!faceId) return null;
  const [face] = await db
    .select({ id: faceModels.id, gender: faceModels.gender, active: faceModels.active })
    .from(faceModels)
    .where(eq(faceModels.id, faceId));
  return face ?? null;
}

// ---- Reads -------------------------------------------------------------------------------------------

async function getSkinProfile(ctx: ToolContext) {
  const profile = await confirmedProfile(ctx.userId);
  if (!profile) return { profile: null, note: "No confirmed skin profile yet: the user sets it up by describing their skin before their first scan." };
  const face = await faceModelOf(ctx.userId, profile.faceModelId);
  return {
    profile: {
      description: profile.rawDescription || null,
      concerns: profile.concerns.map((c) => ({ concern: c.concern, severity: c.severity, areas: c.areas })),
      confirmedOn: profile.confirmedAt ? day(profile.confirmedAt) : null,
      faceModel: face ? { gender: face.gender } : null,
    },
  };
}

const productKey = (scan: { extraction: { brand: string | null; name: string | null } }) =>
  normalizedProductKey(scan.extraction.brand, scan.extraction.name ?? "");

async function listScannedProducts(ctx: ToolContext, search: string | null) {
  const rows = await db
    .select()
    .from(productScans)
    .where(and(eq(productScans.userId, ctx.userId), inArray(productScans.status, ["identified", "partial"])))
    .orderBy(desc(productScans.createdAt))
    .limit(60);
  const usable = rows.filter(canSimulate);
  const simulated = usable.length
    ? await db
        .select({ scanId: simulations.productScanId })
        .from(simulations)
        .where(and(eq(simulations.userId, ctx.userId), inArray(simulations.productScanId, usable.map((s) => s.id)), ne(simulations.status, "failed")))
    : [];
  const simulatedKeys = new Set(usable.filter((s) => simulated.some((x) => x.scanId === s.id)).map(productKey));

  const words = (search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const products = [];
  for (const scan of usable) {
    const key = productKey(scan);
    if (seen.has(key)) continue;
    seen.add(key);
    const haystack = [scan.extraction.brand, scan.extraction.name, scan.extraction.category].join(" ").toLowerCase();
    if (words.length && !words.every((w) => haystack.includes(w))) continue;
    products.push({
      scanId: scan.id,
      brand: scan.extraction.brand,
      name: scan.extraction.name,
      category: scan.extraction.category,
      verified: scan.verified,
      scannedOn: day(scan.createdAt),
      simulatedBefore: simulatedKeys.has(key),
    });
    if (products.length >= 15) break;
  }
  return { products, ...(products.length === 0 && { note: search ? "No scanned product matches." : "The user hasn't scanned a readable product yet." }) };
}

/** The user's newest readable scan, for "my last product". */
async function latestScan(userId: string) {
  const rows = await db
    .select()
    .from(productScans)
    .where(and(eq(productScans.userId, userId), inArray(productScans.status, ["identified", "partial"])))
    .orderBy(desc(productScans.createdAt))
    .limit(5);
  return rows.find(canSimulate) ?? null;
}

async function getProductDetails(ctx: ToolContext, scanId: string) {
  const scan = scanId === "latest" ? await latestScan(ctx.userId) : await findScan(ctx.userId, scanId);
  if (!scan) return { error: "scan_not_found" };
  const p = scan.extraction;
  if (canSimulate(scan)) attach(ctx, { type: "product", scanId: scan.id });
  const profile = await confirmedProfile(ctx.userId);
  const relevance = scan.relevance && profile && scan.relevanceProfileId === profile.id ? scan.relevance : null;
  return {
    product: {
      scanId: scan.id,
      readStatus: scan.status,
      brand: p.brand,
      name: p.name,
      category: p.category,
      size: p.size,
      verified: scan.verified,
      readConfidence: p.confidence,
      source: p.source === "manual" ? "typed by the user (label not read)" : "read from the photo",
      ingredients: p.ingredients.slice(0, 40),
      ingredientsShown: p.ingredients.length > 40 ? `first 40 of ${p.ingredients.length}` : undefined,
      actives: p.actives,
      claims: p.claims,
      usagePlan: p.usage ?? null,
      scannedOn: day(scan.createdAt),
    },
    relevanceToCurrentProfile: relevance
      ? {
          score: `${relevance.score}/10`,
          summary: relevance.summary,
          concerns: relevance.concerns.map((c) => ({ concern: c.concern, match: `${c.match}%`, evidence: c.evidence, basis: c.basis, note: c.note })),
        }
      : null,
    ...(!relevance && { relevanceNote: "Not worked out for the current profile yet (it is when a simulation of it starts)." }),
  };
}

async function getRoutines(ctx: ToolContext) {
  const routines = await listRoutines(ctx.userId);
  if (routines.length === 0) return { routines: [], note: "No routines yet: one is set up after a simulation." };
  const until = addDays(ctx.today, 6);
  const done = new Set((await listCompletions(ctx.userId, ctx.today, ctx.today)).map((c) => `${c.routineId}|${c.slot}`));
  const name = (id: string) => routines.find((r) => r.id === id)?.productName ?? "";
  const days = [];
  for (let date = ctx.today; date <= until; date = addDays(date, 1)) {
    const tasks = dueTasks(routines, date).map((t) => ({
      routineId: t.routineId,
      product: name(t.routineId),
      slot: t.slot,
      ...(date === ctx.today && { done: done.has(`${t.routineId}|${t.slot}`) }),
    }));
    days.push({ date, tasks });
  }
  return {
    routines: routines.map((r) => ({
      routineId: r.id,
      product: r.productName,
      brand: r.productBrand,
      category: r.productCategory,
      status: r.status,
      ...(r.status === "paused" && { pausedFrom: r.pausedOn }),
      morning: r.morning,
      evening: r.evening,
      frequency: r.frequency === "label" ? "follows the product's recommendations" : r.frequency === "daily" ? "every day" : "chosen days",
      days: routineWeekdays(r).map((d) => WEEKDAY_NAMES[d]),
      morningReminder: r.morning ? clock(r.morningReminder) : null,
      eveningReminder: r.evening ? clock(r.eveningReminder) : null,
      startedOn: r.startsOn,
    })),
    schedule: days,
  };
}

async function listSimulationsForTool(ctx: ToolContext) {
  const rows = await db
    .select({ sim: simulations, extraction: productScans.extraction })
    .from(simulations)
    .innerJoin(productScans, eq(productScans.id, simulations.productScanId))
    .where(eq(simulations.userId, ctx.userId))
    .orderBy(desc(simulations.createdAt))
    .limit(10);
  const locked = rows.length
    ? await db
        .select({ id: simulationFrames.simulationId })
        .from(simulationFrames)
        .where(and(inArray(simulationFrames.simulationId, rows.map((r) => r.sim.id)), eq(simulationFrames.status, "locked")))
    : [];
  const profile = await confirmedProfile(ctx.userId);
  return {
    simulations: rows.map(({ sim, extraction }) => ({
      simulationId: sim.id,
      product: sim.productSnapshot?.name ?? extraction.name,
      brand: sim.productSnapshot?.brand ?? extraction.brand,
      status: sim.status,
      inHistory: sim.savedAt !== null,
      startedOn: day(sim.createdAt),
      relevanceScore: sim.relevance ? `${sim.relevance.score}/10` : null,
      someDaysLocked: locked.some((l) => l.id === sim.id),
      madeWithCurrentProfile: profile?.id === sim.skinProfileId,
    })),
  };
}

async function getSimulationForTool(ctx: ToolContext, simulationId: string) {
  const [newest] =
    simulationId === "latest"
      ? await db.select({ id: simulations.id }).from(simulations).where(eq(simulations.userId, ctx.userId)).orderBy(desc(simulations.createdAt)).limit(1)
      : [];
  const sim = await findSimulation(ctx.userId, newest?.id ?? simulationId);
  if (!sim) return { error: "simulation_not_found" };
  const [[profile], frames, [scan]] = await Promise.all([
    db.select({ concerns: skinProfiles.concerns }).from(skinProfiles).where(eq(skinProfiles.id, sim.skinProfileId)),
    db.select({ day: simulationFrames.day, status: simulationFrames.status }).from(simulationFrames).where(eq(simulationFrames.simulationId, sim.id)),
    db.select({ extraction: productScans.extraction }).from(productScans).where(eq(productScans.id, sim.productScanId)),
  ]);
  attach(ctx, { type: "simulation", simulationId: sim.id });
  const lockedDays = frames.filter((f) => f.status === "locked").map((f) => f.day);
  const relevance = sim.relevance;
  // Locked days' text stays with the locked images: the user sees both when they open the simulation.
  const summaries = sim.summaries
    ? Object.fromEntries(Object.entries(sim.summaries).filter(([key]) => !lockedDays.includes(Number(key.slice(3)))))
    : null;
  return {
    simulation: {
      simulationId: sim.id,
      status: sim.status,
      ...(sim.errorCode && { problem: sim.errorCode }),
      startedOn: day(sim.createdAt),
      inHistory: sim.savedAt !== null,
      product: {
        name: sim.productSnapshot?.name ?? scan?.extraction.name ?? null,
        brand: sim.productSnapshot?.brand ?? scan?.extraction.brand ?? null,
        category: sim.productSnapshot?.category ?? scan?.extraction.category ?? null,
        verified: sim.productSnapshot?.verified ?? false,
      },
      skinProfileUsed: profile?.concerns.map((c) => ({ concern: c.concern, severity: c.severity })) ?? [],
      relevance: relevance
        ? {
            score: `${relevance.score}/10`,
            summary: relevance.summary,
            concerns: relevance.concerns.map((c) => ({ concern: c.concern, match: `${c.match}%`, evidence: c.evidence, note: c.note })),
          }
        : null,
      conservativeTimeline: sim.plan?.conservative ?? null,
      daySummaries: summaries,
      lockedDays,
      frames: frames.map((f) => ({ day: f.day, status: f.status })),
    },
  };
}

// ---- Shopping ---------------------------------------------------------------------------------------------

/** Products for sale matching the request, each shown as a card: the only ones the reply may name. */
async function searchListings(ctx: ToolContext, call: Extract<ToolCall, { name: "search_listings" }>) {
  const search = async (concerns: string[]) =>
    (
      await runSearch(
        {
          q: call.query ?? "",
          filters: {
            category: null,
            brands: [],
            shops: [],
            concerns,
            ingredients: [],
            minPrice: null,
            maxPrice: call.maxPriceMad === null ? null : Math.round(call.maxPriceMad * 100),
            deals: false,
            simulatable: call.onlySimulatable,
          },
          sort: call.cheapestFirst ? "price_asc" : "relevance",
          area: ctx.area,
          understand: false,
          page: 0,
        },
        normalizeQuery(call.query ?? ""),
        null,
      )
    ).cards;
  let cards = await search(call.concern ? [call.concern] : []);
  // Many products say nothing about concerns: rather than nothing, the rest of the request, told apart.
  const anyConcern = cards.length === 0 && call.concern !== null;
  if (anyConcern) cards = await search([]);
  const shown = cards.filter((card) => attach(ctx, { type: "listing", slug: card.slug, cityId: writeArea(ctx.area) })).slice(0, MAX_LISTINGS);
  if (shown.length === 0) {
    return {
      products: [],
      note: cards.length > 0 ? "This reply already shows as many products as it can." : "Nothing for sale matches. Try once with fewer words or without a filter; if there is still nothing, say so.",
    };
  }
  const details = await db
    .select({ slug: catalogProducts.slug, concerns: catalogProducts.concerns, ingredients: catalogProducts.ingredients })
    .from(catalogProducts)
    .where(inArray(catalogProducts.slug, shown.map((card) => card.slug)));
  return {
    deliveredTo: ctx.area.city ?? "any city",
    ...(anyConcern && {
      note: `No product for sale is listed for ${call.concern}. These match the rest of the request: recommend one only if its ingredients are generally known to help with that concern, and say it isn't listed for it. Otherwise say none is.`,
    }),
    products: shown.map((card) => {
      const detail = details.find((d) => d.slug === card.slug);
      return {
        name: card.name,
        brand: card.brand,
        category: card.categoryId,
        price: formatMad(card.price, ctx.locale),
        ...(card.compareAtPrice && { usualPrice: formatMad(card.compareAtPrice, ctx.locale) }),
        shop: card.shop.name,
        shopVerifiedByNeem: card.shop.verified,
        otherShopsSellingIt: card.shopCount - 1,
        ...(card.cities && { notDeliveredToTheUser: true, deliveredOnlyTo: card.cities }),
        rating: card.ratingAvg === null ? null : `${(card.ratingAvg / 100).toFixed(1)}/5 from ${card.ratingCount} buyer(s)`,
        listedForConcerns: detail?.concerns ?? [],
        ingredients: detail?.ingredients?.inci.slice(0, 15) ?? "not known",
        canSimulate: card.simulatable,
      };
    }),
  };
}

const ORDER_MEANING: Record<OrderStatus, string> = {
  placed: "waiting for the shop to call the buyer and confirm; not sent yet",
  confirmed: "the shop confirmed it and is preparing it; not sent yet",
  shipped: "on its way; the buyer pays in cash when it arrives",
  delivered: "delivered",
  cancelled: "cancelled; nothing to pay",
  rejected: "the shop declined it; nothing to pay",
  returned: "returned to the shop",
};

async function getOrderStatus(ctx: ToolContext, number: string) {
  const orders = await memberOrders(ctx.userId);
  const brief = (order: (typeof orders)[number]) => ({ number: order.number, shop: order.shop.name, status: order.status, placedOn: order.placedAt.slice(0, 10) });
  if (orders.length === 0) {
    return { error: "no_orders", hint: "No order on this account. One placed without signing in is in Profile, My orders, on the phone it was placed from." };
  }
  const summary = number === "latest" ? orders[0] : orders.find((order) => order.number === number || order.number === `NM-${number}`);
  const order = summary && (await orderDetail({ userId: ctx.userId, number: summary.number }));
  if (!order) return { error: "order_not_found", recentOrders: orders.slice(0, 5).map(brief) };
  attach(ctx, { type: "order", number: order.number });
  const on = (time: string | null) => time?.slice(0, 10) ?? null;
  // The address and phone stay out: the answer doesn't need them.
  return {
    order: {
      number: order.number,
      status: order.status,
      meaning: ORDER_MEANING[order.status],
      shop: { name: order.shop.name, phone: order.shop.phone, whatsapp: order.shop.whatsapp },
      items: order.items.map((item) => ({ name: item.name, brand: item.brand, size: item.variant, quantity: item.quantity })),
      total: formatMad(order.total, ctx.locale),
      placedOn: on(order.times.placed),
      confirmedOn: on(order.times.confirmed),
      shippedOn: on(order.times.shipped),
      deliveredOn: on(order.times.delivered),
      deliveryDate: order.status === "delivered" ? on(order.times.delivered) : "not known",
      canCancel: order.canCancel,
      canReturn: order.canReturn,
      ...(order.returnUntil && { returnUntil: on(order.returnUntil) }),
      ...(order.return && { returnStatus: order.return.status }),
    },
    otherRecentOrders: orders.filter((other) => other.number !== order.number).slice(0, 4).map(brief),
  };
}

// ---- Proposals (nothing happens until the user confirms) -------------------------------------------------

async function recordAction(ctx: ToolContext, input: AssistantActionInput, sameTarget: (existing: AssistantActionInput) => boolean) {
  // The same offer still open in this conversation: show that card again instead of a second one.
  const open = await db
    .select({ id: assistantActions.id, input: assistantActions.input, createdAt: assistantActions.createdAt })
    .from(assistantActions)
    .where(
      and(
        eq(assistantActions.conversationId, ctx.conversationId),
        eq(assistantActions.kind, input.kind),
        eq(assistantActions.status, "proposed"),
      ),
    );
  const reusable = open.find((a) => sameTarget(a.input) && Date.now() - a.createdAt.getTime() < ACTION_TTL_MS);
  if (reusable) {
    attach(ctx, { type: "action", actionId: reusable.id });
    return reusable.id;
  }
  const [row] = await db
    .insert(assistantActions)
    .values({ userId: ctx.userId, conversationId: ctx.conversationId, messageId: ctx.messageId, kind: input.kind, input })
    .returning({ id: assistantActions.id });
  attach(ctx, { type: "action", actionId: row.id });
  return row.id;
}

/** An offer the user hasn't confirmed within a day lapses (the data it was based on may have moved on). */
export const ACTION_TTL_MS = 24 * 60 * 60 * 1000;

async function proposeSimulation(ctx: ToolContext, scanId: string, confirmRepeat: boolean) {
  const scan = await findScan(ctx.userId, scanId);
  if (!scan) return { error: "scan_not_found" };
  if (!canSimulate(scan)) return { error: "product_not_readable", hint: "Ask the user to scan the product again (front and ingredient label)." };
  const profile = await confirmedProfile(ctx.userId);
  if (!profile) return { error: "no_confirmed_profile", hint: "The user needs to describe their skin first (Scan tab or the Skin Profile card)." };
  const face = await faceModelOf(ctx.userId, profile.faceModelId);
  if (!face?.active) return { error: "no_face_model", hint: "The user needs to choose a face model first." };

  const [running] = await db
    .select({ id: simulations.id })
    .from(simulations)
    .where(and(eq(simulations.userId, ctx.userId), inArray(simulations.status, [...ACTIVE])));
  if (running) {
    attach(ctx, { type: "simulation", simulationId: running.id });
    return { error: "simulation_in_progress", simulationId: running.id, hint: "Only one simulation runs at a time; this one should be ready in about a minute." };
  }

  // Switched off in app_config: no card that would fail on Confirm.
  if (await isPaused("simulations")) {
    return { error: "simulations_paused", hint: "New simulations are paused for a short while. Say so calmly; their saved simulations and routines are unaffected. Suggest trying again later." };
  }

  // The day's simulations are used: no card that would fail on Confirm (starting it checks again).
  const allowance = await plusAllowance(ctx.userId);
  if (allowance.remaining === 0) {
    return {
      error: "daily_limit",
      limit: allowance.limit,
      nextFreesUpIn: allowance.nextAt ? untilWords(allowance.nextAt, new Date()) : null,
      hint: `Neem Plus allows ${allowance.limit} new simulations in any 24 hours. Say when the next one frees up; the menu and Profile show it too.`,
    };
  }

  if (!confirmRepeat) {
    // The same product (any scan of it) already simulated on this very profile.
    const key = productKey(scan);
    const previous = await db
      .select({ id: simulations.id, createdAt: simulations.createdAt, extraction: productScans.extraction })
      .from(simulations)
      .innerJoin(productScans, eq(productScans.id, simulations.productScanId))
      .where(and(eq(simulations.userId, ctx.userId), eq(simulations.skinProfileId, profile.id), ne(simulations.status, "failed")))
      .orderBy(desc(simulations.createdAt));
    const same = previous.find((p) => productKey({ extraction: p.extraction }) === key);
    if (same) {
      attach(ctx, { type: "simulation", simulationId: same.id });
      return {
        error: "already_simulated",
        simulationId: same.id,
        startedOn: day(same.createdAt),
        hint: "Offer to open it. A new run on the same profile would look the same; only propose again with confirm_repeat if the user insists.",
      };
    }
  }

  const input: AssistantActionInput = { kind: "start_simulation", scanId: scan.id, productName: scan.extraction.name, productBrand: scan.extraction.brand };
  await recordAction(ctx, input, (existing) => existing.kind === "start_simulation" && existing.scanId === scan.id);
  return { status: "card_shown_waiting_for_confirmation", product: scan.extraction.name ?? scan.extraction.brand };
}

async function proposeRoutineChange(ctx: ToolContext, routineId: string, change: "pause" | "resume") {
  if (!isUuid(routineId)) return { error: "routine_not_found" };
  const routine = await findRoutine(ctx.userId, routineId);
  if (!routine) return { error: "routine_not_found" };
  if (change === "pause" && routine.status === "paused") return { error: "already_paused" };
  if (change === "resume" && routine.status === "active") return { error: "already_active" };
  const kind = change === "pause" ? "pause_routine" : "resume_routine";
  await recordAction(
    ctx,
    { kind, routineId: routine.id, productName: routine.productName, productBrand: routine.productBrand },
    (existing) => "routineId" in existing && existing.routineId === routine.id,
  );
  return { status: "card_shown_waiting_for_confirmation", routine: routine.productName };
}

async function proposeTaskDone(ctx: ToolContext, routineId: string, slot: "morning" | "evening") {
  if (!isUuid(routineId)) return { error: "routine_not_found" };
  const routine = await findRoutine(ctx.userId, routineId);
  if (!routine) return { error: "routine_not_found" };
  if (!canCompleteTask(routine, ctx.today, slot)) return { error: "not_due_today" };
  const completions = await listCompletions(ctx.userId, ctx.today, ctx.today);
  if (completions.some((c) => c.routineId === routine.id && c.slot === slot)) return { error: "already_done" };
  await recordAction(
    ctx,
    { kind: "complete_task", routineId: routine.id, productName: routine.productName, productBrand: routine.productBrand, slot, date: ctx.today },
    (existing) => existing.kind === "complete_task" && existing.routineId === routine.id && existing.slot === slot && existing.date === ctx.today,
  );
  return { status: "card_shown_waiting_for_confirmation", routine: routine.productName, slot };
}

/** Runs one validated tool call for the user in `ctx`. */
export async function runTool(ctx: ToolContext, call: ToolCall): Promise<unknown> {
  switch (call.name) {
    case "get_skin_profile":
      return getSkinProfile(ctx);
    case "list_scanned_products":
      return listScannedProducts(ctx, call.search);
    case "get_product_details":
      return getProductDetails(ctx, call.scanId);
    case "get_routines":
      return getRoutines(ctx);
    case "list_simulations":
      return listSimulationsForTool(ctx);
    case "get_simulation":
      return getSimulationForTool(ctx, call.simulationId);
    case "propose_simulation":
      return proposeSimulation(ctx, call.scanId, call.confirmRepeat);
    case "propose_routine_change":
      return proposeRoutineChange(ctx, call.routineId, call.change);
    case "propose_task_done":
      return proposeTaskDone(ctx, call.routineId, call.slot);
    case "search_listings":
      return searchListings(ctx, call);
    case "get_order_status":
      return getOrderStatus(ctx, call.number);
    case "suggest_scan":
      attach(ctx, { type: "scan_product" });
      return { status: "scan_button_shown" };
    case "prepare_report":
      attach(ctx, { type: "report", kind: call.kind, days: call.days });
      return { status: "report_card_shown", kind: call.kind, days: call.days, note: "The user taps the card to make the PDF on their phone." };
  }
}
