import { useAuth } from "@clerk/expo";
import { useCallback, useLayoutEffect, useRef } from "react";

import { guestId } from "@/lib/guest-id";

/** A non-2xx answer from an API route, with the route's `{ error }` code when it sent one. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
    /** What else the error said (e.g. `nextAt` with the daily limit). */
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/**
 * No answer within the time allowed. A TypeError, like fetch's own "no connection" error, so every
 * screen shows it the same way (check your connection, Try again). Resending is safe: the slow
 * calls are idempotent (request ids, cached readings).
 */
export class RequestTimeout extends TypeError {}

/** Most calls answer in well under a second; this long means the connection is failing. */
const DEFAULT_TIMEOUT_MS = 20_000;
/** AI readings (product, skin, relevance): the server reads with a model for up to about a minute. */
export const READING_TIMEOUT_MS = 90_000;

/**
 * The catalog, the same for everyone: read without the session, which Clerk may have to fetch or
 * renew over the network first. These routes never look at who is asking.
 */
const OPEN_READS = /^\/api\/marketplace\/(home|meta|search|shops|products)(\/|\?|$)/;

/** Aborts after `ms`, or when `outer` aborts; `timedOut` tells the two apart. */
export function timeoutSignal(ms: number, outer?: AbortSignal | null) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  const forward = () => controller.abort();
  outer?.addEventListener("abort", forward, { once: true });
  if (outer?.aborted) controller.abort();
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    clear: () => {
      clearTimeout(timer);
      outer?.removeEventListener("abort", forward);
    },
  };
}

// When the app's requests last failed for lack of a connection (null once one gets an answer).
let offlineSince: number | null = null;

/** The last request to the app's server got no answer at all: the phone looks offline. */
export const looksOffline = () => offlineSince !== null;

/**
 * fetch() for the app's own API routes, with the Clerk session token attached (when signed in) and
 * this install's guest id (the guest routes group a visitor's cart and orders by it).
 * Relative paths resolve to the dev server in development (Expo Router API routes).
 *
 * The returned function never changes identity: Clerk's getToken can be a new function on any
 * render, and screens list `api` in effect dependencies, so a changing `api` would refetch in a loop.
 */
export function useApi() {
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  useLayoutEffect(() => {
    getTokenRef.current = getToken;
  });

  return useCallback(
    async (path: `/api/${string}`, init: Omit<RequestInit, "body"> & { json?: unknown; timeoutMs?: number } = {}) => {
      const { json, headers, timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...rest } = init;
      const token = (rest.method ?? "GET") === "GET" && OPEN_READS.test(path) ? null : await getTokenRef.current();
      // A request on a failing connection can otherwise wait forever, with the screen waiting on it.
      const timeout = timeoutSignal(timeoutMs, signal);
      let response: Response;
      try {
        response = await fetch(path, {
          ...rest,
          signal: timeout.signal,
          headers: {
            ...(json !== undefined && { "Content-Type": "application/json" }),
            ...(token && { Authorization: `Bearer ${token}` }),
            "X-Neem-Guest": guestId(),
            ...headers,
          },
          body: json !== undefined ? JSON.stringify(json) : undefined,
        });
      } catch (err) {
        if (timeout.timedOut()) throw new RequestTimeout(`${init.method ?? "GET"} ${path} timed out after ${timeoutMs} ms`);
        // No answer at all: the connection is down (fetch rejects with a TypeError then).
        if (err instanceof TypeError) offlineSince ??= Date.now();
        throw err;
      } finally {
        timeout.clear();
      }
      // Any answer, even an error, means the server is reachable again.
      offlineSince = null;
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ({ error?: unknown } & Record<string, unknown>) | null;
        const code = typeof body?.error === "string" ? body.error : null;
        throw new ApiError(`${init.method ?? "GET"} ${path} failed: ${response.status}`, response.status, code, body ?? {});
      }
      return response;
    },
    [],
  );
}
