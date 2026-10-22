import { useAuth } from "@clerk/expo";
import { useCallback, useLayoutEffect, useRef } from "react";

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

// When the app's requests last failed for lack of a connection (null once one gets an answer).
let offlineSince: number | null = null;

/** The last request to the app's server got no answer at all: the phone looks offline. */
export const looksOffline = () => offlineSince !== null;

/**
 * fetch() for the app's own API routes, with the Clerk session token attached.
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
    async (path: `/api/${string}`, init: Omit<RequestInit, "body"> & { json?: unknown } = {}) => {
      const { json, headers, ...rest } = init;
      const token = await getTokenRef.current();
      let response: Response;
      try {
        response = await fetch(path, {
          ...rest,
          headers: {
            ...(json !== undefined && { "Content-Type": "application/json" }),
            ...(token && { Authorization: `Bearer ${token}` }),
            ...headers,
          },
          body: json !== undefined ? JSON.stringify(json) : undefined,
        });
      } catch (err) {
        // No answer at all: the connection is down (fetch rejects with a TypeError then).
        if (err instanceof TypeError) offlineSince ??= Date.now();
        throw err;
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
