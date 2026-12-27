import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { currentLanguage } from "@/i18n";
import { ApiError, RequestTimeout, useApi } from "@/lib/api";
import type {
  AssistantActionDto,
  AssistantConversationDto,
  AssistantMessageDto,
  AssistantReplyDto,
} from "@/lib/assistant-types";
import { shownCities } from "@/lib/marketplace/city";
import { toDateKey } from "@/lib/routine-schedule";
import { newRequestId } from "@/lib/simulation-client";
import { requestWidgetRefresh } from "@/lib/widgets/refresh";

export type * from "@/lib/assistant-types";

/**
 * A message as the screen shows it: `sending` until the reply arrives, `failed` when it didn't,
 * `typing` while a reply that just arrived is being written out.
 */
export type ChatMessage = AssistantMessageDto & { sending?: boolean; failed?: string | null; typing?: boolean };

type State = { status: "loading" } | { status: "error" } | { status: "locked" } | { status: "ready" };

// A message still being answered (another device, or a request cut off): ask again after a moment.
const IN_PROGRESS_RETRY_MS = [2500, 5000, 10000];
/** Past the server's own 2 minutes for a reply, with room for the connection. */
const REPLY_TIMEOUT_MS = 150_000;

// A timed-out send did reach the server: "no reply yet", and Try again picks the reply up.
const errorCode = (err: unknown) =>
  err instanceof ApiError ? (err.code ?? (err.status >= 500 ? "ai_unavailable" : "generic")) : err instanceof RequestTimeout ? "unanswered" : "network";

/**
 * The Neem Assistant's conversation (Neem Plus): loads the open conversation each time the screen
 * comes into focus, sends messages (shown at once; the reply follows, a few seconds later), and
 * answers action cards. A failed message keeps its request id, so retrying never gets two replies.
 */
export function useAssistant(enabled: boolean) {
  const api = useApi();
  const [state, setState] = useState<State>({ status: "loading" });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // The open conversation is saved; how many saved conversations there are (for the "⋯" menu).
  const [saved, setSaved] = useState({ current: false, count: 0 });
  // Messages the screen is still waiting on: a reload mustn't drop them.
  const sendingRef = useRef(new Set<string>());
  // Replies still being written out: a reload keeps them typing instead of showing them whole.
  const typingRef = useRef(new Set<string>());

  const load = useCallback(async () => {
    try {
      const response = await api("/api/assistant", { headers: { "Cache-Control": "no-cache" } });
      const conversation = (await response.json()) as AssistantConversationDto;
      setSaved({ current: conversation.saved, count: conversation.savedCount });
      setMessages((current) => {
        const kept = current.filter((m) => m.requestId && sendingRef.current.has(m.requestId) && !conversation.messages.some((x) => x.requestId === m.requestId));
        const loaded: ChatMessage[] = conversation.messages.map((m, i, all) => {
          // A last message with no reply (the app was closed while it was answered, or it failed).
          if (typingRef.current.has(m.id)) return { ...m, typing: true };
          const waiting = !!m.requestId && sendingRef.current.has(m.requestId);
          if (waiting) return { ...m, sending: true };
          return m.role === "user" && i === all.length - 1 ? { ...m, failed: "unanswered" } : m;
        });
        return [...loaded, ...kept];
      });
      setState({ status: "ready" });
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) return setState({ status: "locked" });
      console.warn("Loading the assistant conversation failed:", err);
      setState((current) => (current.status === "ready" ? current : { status: "error" }));
    }
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      if (enabled) void load();
      else setState({ status: "locked" });
    }, [enabled, load]),
  );

  const post = useCallback(
    async (requestId: string, text: string) => {
      sendingRef.current.add(requestId);
      setMessages((current) => current.map((m) => (m.requestId === requestId ? { ...m, sending: true, failed: null } : m)));
      try {
        for (let attempt = 0; ; attempt++) {
          try {
            const response = await api("/api/assistant/messages", {
              method: "POST",
              json: { requestId, text, locale: currentLanguage(), today: toDateKey(new Date()), city: shownCities() },
              // A reply takes a few model turns; the server gives it up to 2 minutes.
              timeoutMs: REPLY_TIMEOUT_MS,
            });
            const { message, reply } = (await response.json()) as AssistantReplyDto;
            typingRef.current.add(reply.id);
            setMessages((current) => [
              ...current.filter((m) => m.requestId !== requestId && m.id !== reply.id),
              message,
              { ...reply, typing: true },
            ]);
            return;
          } catch (err) {
            const delay = IN_PROGRESS_RETRY_MS[attempt];
            if (err instanceof ApiError && err.code === "reply_in_progress" && delay !== undefined) {
              await new Promise((resolve) => setTimeout(resolve, delay));
              continue;
            }
            throw err;
          }
        }
      } catch (err) {
        console.warn("Sending to the assistant failed:", err);
        const code = errorCode(err);
        if (code === "plus_required") setState({ status: "locked" });
        setMessages((current) => current.map((m) => (m.requestId === requestId ? { ...m, sending: false, failed: code } : m)));
      } finally {
        sendingRef.current.delete(requestId);
      }
    },
    [api],
  );

  /** Shows the message at once and asks for the reply. */
  const send = useCallback(
    (text: string) => {
      const requestId = newRequestId();
      setMessages((current) => [
        ...current,
        { id: `local-${requestId}`, role: "user", content: text, createdAt: new Date().toISOString(), requestId, attachments: [], sending: true },
      ]);
      void post(requestId, text);
    },
    [post],
  );

  /** Sends a failed message again, with its own request id. */
  const retry = useCallback(
    (message: ChatMessage) => {
      if (message.requestId) void post(message.requestId, message.content);
    },
    [post],
  );

  /** A reply has been written out in full: it shows as a normal message from now on. */
  const finishTyping = useCallback((id: string) => {
    typingRef.current.delete(id);
    setMessages((current) => current.map((m) => (m.id === id && m.typing ? { ...m, typing: false } : m)));
  }, []);

  const replaceAction = useCallback((action: AssistantActionDto) => {
    setMessages((current) =>
      current.map((m) =>
        m.attachments.some((a) => a.type === "action" && a.action.id === action.id)
          ? { ...m, attachments: m.attachments.map((a) => (a.type === "action" && a.action.id === action.id ? { type: "action", action } : a)) }
          : m,
      ),
    );
  }, []);

  /**
   * Confirm or cancel an action card. The card shows the new state at once; the result (e.g. the
   * simulation it started) comes back from the server. Throws the server's refusal, with the card restored.
   */
  const decide = useCallback(
    async (action: AssistantActionDto, decision: "confirm" | "cancel") => {
      replaceAction({ ...action, status: decision === "confirm" ? "running" : "cancelled" });
      try {
        const response = await api(`/api/assistant/actions/${action.id}`, {
          method: "POST",
          json: { decision, locale: currentLanguage(), today: toDateKey(new Date()) },
        });
        const updated = (await response.json()) as AssistantActionDto;
        replaceAction(updated);
        // A ticked task or a paused routine shows on the Daily Routine widget too.
        if (decision === "confirm") requestWidgetRefresh();
        return updated;
      } catch (err) {
        if (err instanceof ApiError && err.code === "expired") replaceAction({ ...action, status: "expired" });
        else replaceAction(action);
        if (err instanceof ApiError && err.code === "plus_required") setState({ status: "locked" });
        throw err;
      }
    },
    [api, replaceAction],
  );

  /**
   * "Clear conversation": the screen clears at once. On the server an unsaved conversation is
   * deleted; a saved one stays in Saved conversations.
   */
  const clear = useCallback(async () => {
    const previous = { messages, saved };
    setMessages([]);
    setSaved((current) => ({ current: false, count: current.count }));
    try {
      const response = await api("/api/assistant", { method: "DELETE" });
      const conversation = (await response.json()) as AssistantConversationDto;
      setSaved({ current: conversation.saved, count: conversation.savedCount });
    } catch (err) {
      console.warn("Clearing the conversation failed:", err);
      setMessages(previous.messages);
      setSaved(previous.saved);
      throw err;
    }
  }, [api, messages, saved]);

  /** "Save conversation": shown as saved at once; restored if the server refuses. */
  const save = useCallback(async () => {
    const previous = saved;
    setSaved((current) => ({ current: true, count: current.current ? current.count : current.count + 1 }));
    try {
      const response = await api("/api/assistant", { method: "PATCH" });
      const conversation = (await response.json()) as AssistantConversationDto;
      setSaved({ current: conversation.saved, count: conversation.savedCount });
    } catch (err) {
      console.warn("Saving the conversation failed:", err);
      setSaved(previous);
      throw err;
    }
  }, [api, saved]);

  return { state, messages, saved, send, retry, decide, finishTyping, clear, save, reload: load };
}
