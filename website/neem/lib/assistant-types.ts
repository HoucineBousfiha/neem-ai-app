// Copied from src/lib/assistant-types.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Shared by the app and the server: types only (the server's tests run in plain Node).
import type { ListingCard } from "@neem/lib/server/marketplace/catalog";
import type { OrderSummary } from "@neem/shared/marketplace";

/** What the Neem Assistant can offer to do. Each runs only once the user confirms it on its card. */
export type AssistantActionKind = "start_simulation" | "pause_routine" | "resume_routine" | "complete_task";

export type AssistantActionStatus = "proposed" | "running" | "completed" | "failed" | "cancelled" | "expired";

/** What an action acts on, recorded when it is offered (names are copies, for its card). */
export type AssistantActionInput =
  | { kind: "start_simulation"; scanId: string; productName: string | null; productBrand: string | null }
  | { kind: "pause_routine" | "resume_routine"; routineId: string; productName: string; productBrand: string | null }
  | { kind: "complete_task"; routineId: string; productName: string; productBrand: string | null; slot: "morning" | "evening"; date: string };

/**
 * A Skincare Report the assistant prepared: which one. The PDF is made on the phone from the user's
 * records when they tap the card (so it always shows their latest data), never by the assistant.
 */
export type AssistantReportCard = { kind: "complete" | "period"; days: 7 | 30 | 90 | null };

/** What a message shows under its text, stored as references and filled in each time it's read. */
export type AssistantAttachment =
  | { type: "action"; actionId: string }
  | { type: "simulation"; simulationId: string }
  | { type: "product"; scanId: string }
  | { type: "scan_product" }
  /** A product for sale, found for the cities the buyer looked at then (`cityId`: an area's word, src/shared/marketplace/area.ts). */
  | { type: "listing"; slug: string; cityId: string | null }
  | { type: "order"; number: string }
  | ({ type: "report" } & AssistantReportCard);

export type AssistantActionDto = {
  id: string;
  kind: AssistantActionKind;
  status: AssistantActionStatus;
  input: AssistantActionInput;
  /** The simulation it started, or the one already running when it couldn't start. */
  simulationId: string | null;
  errorCode: string | null;
};

export type AssistantSimulationCard = {
  id: string;
  status: "queued" | "planning" | "generating" | "completed" | "failed";
  productName: string | null;
  productBrand: string | null;
  /** Signed product photo (private file). */
  imageUrl: string | null;
  savedAt: string | null;
  createdAt: string;
};

export type AssistantProductCard = {
  scanId: string;
  name: string | null;
  brand: string | null;
  category: string | null;
  verified: boolean;
  imageUrl: string | null;
};

export type AssistantAttachmentDto =
  | { type: "action"; action: AssistantActionDto }
  | { type: "simulation"; simulation: AssistantSimulationCard }
  | { type: "product"; product: AssistantProductCard }
  | { type: "scan_product" }
  | { type: "listing"; listing: ListingCard }
  | { type: "order"; order: OrderSummary }
  | ({ type: "report" } & AssistantReportCard);

export type AssistantMessageDto = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  /** The app's id for a user message (resending it returns the same reply). */
  requestId: string | null;
  attachments: AssistantAttachmentDto[];
};

export type AssistantConversationDto = {
  conversationId: string | null;
  messages: AssistantMessageDto[];
  /** The open conversation is saved. */
  saved: boolean;
  /** Saved conversations the user has (the open one included when saved). */
  savedCount: number;
};

/** A saved conversation in the list: named after the user's first message. */
export type AssistantSavedConversationDto = { id: string; title: string | null; savedAt: string };

/** A saved conversation opened from the list. */
export type AssistantSavedConversationDetailDto = AssistantSavedConversationDto & { messages: AssistantMessageDto[] };

/** The answer to one user message: the stored message and the assistant's reply. */
export type AssistantReplyDto = {
  conversationId: string;
  message: AssistantMessageDto;
  reply: AssistantMessageDto;
};

/** Longest message the user can send. */
export const ASSISTANT_MAX_MESSAGE = 1000;
