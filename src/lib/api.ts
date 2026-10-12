import { useAuth } from "@clerk/expo";
import { useCallback } from "react";

/**
 * fetch() for the app's own API routes, with the Clerk session token attached.
 * Relative paths resolve to the dev server in development (Expo Router API routes).
 */
export function useApi() {
  const { getToken } = useAuth();

  return useCallback(
    async (path: `/api/${string}`, init: Omit<RequestInit, "body"> & { json?: unknown } = {}) => {
      const { json, headers, ...rest } = init;
      const token = await getToken();
      const response = await fetch(path, {
        ...rest,
        headers: {
          ...(json !== undefined && { "Content-Type": "application/json" }),
          ...(token && { Authorization: `Bearer ${token}` }),
          ...headers,
        },
        body: json !== undefined ? JSON.stringify(json) : undefined,
      });
      if (!response.ok) throw new Error(`${init.method ?? "GET"} ${path} failed: ${response.status}`);
      return response;
    },
    [getToken],
  );
}
