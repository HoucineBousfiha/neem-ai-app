// Cross-origin access for the website (neemai.app), which calls this API from the browser for
// everything that writes (cart, checkout, orders, seller and admin; PLAN.md 7.3). The app itself
// isn't a browser and needs none of this. Only the listed origins get CORS headers; others get the
// response without them, so their browsers refuse to read it.

/** Production, its www, and the local Next.js dev server. Extra origins (previews): WEB_ORIGINS, comma-separated. */
const DEFAULT_ORIGINS = ["https://neemai.app", "https://www.neemai.app", "http://localhost:3000"];

export function allowedOrigins(env: string | undefined = process.env.WEB_ORIGINS): string[] {
  const extra = (env ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return [...new Set([...DEFAULT_ORIGINS, ...extra])];
}

const ALLOWED_HEADERS = "Authorization, Content-Type, X-Neem-Guest, X-Request-Id";
const ALLOWED_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS";

/** The CORS headers for a request's origin, or null when the origin isn't one of ours. */
export function corsHeaders(origin: string | null, origins = allowedOrigins()): Record<string, string> | null {
  if (!origin || !origins.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": ALLOWED_METHODS,
    "Access-Control-Allow-Headers": ALLOWED_HEADERS,
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/** The answer to a browser's preflight: 204 with CORS headers for our origins, 403 otherwise. */
export function preflight(request: Request, origins = allowedOrigins()): Response {
  const headers = corsHeaders(request.headers.get("origin"), origins);
  return headers ? new Response(null, { status: 204, headers }) : new Response(null, { status: 403 });
}

/** The response, with CORS headers added when the request came from one of our origins. */
export function withCors(request: Request, response: Response, origins = allowedOrigins()): Response {
  const headers = corsHeaders(request.headers.get("origin"), origins);
  if (!headers) return response;
  const merged = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers)) {
    if (name === "Vary") merged.append("Vary", value);
    else merged.set(name, value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: merged });
}
