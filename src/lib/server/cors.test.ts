/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { allowedOrigins, corsHeaders, preflight, withCors } from "./cors.ts";

const origins = allowedOrigins("https://preview.neemai.app/, ");
const request = (origin?: string) => new Request("https://api.example/api/health", { headers: origin ? { origin } : {} });

describe("cors", () => {
  it("allows the website, its www, local dev and extra origins", () => {
    assert.deepEqual(origins, ["https://neemai.app", "https://www.neemai.app", "http://localhost:3000", "https://preview.neemai.app"]);
  });

  it("gives headers only to our origins", () => {
    assert.equal(corsHeaders("https://neemai.app", origins)?.["Access-Control-Allow-Origin"], "https://neemai.app");
    assert.equal(corsHeaders("https://evil.example", origins), null);
    assert.equal(corsHeaders(null, origins), null);
  });

  it("answers preflights", () => {
    assert.equal(preflight(request("https://neemai.app"), origins).status, 204);
    assert.equal(preflight(request("https://evil.example"), origins).status, 403);
  });

  it("adds headers to responses for our origins and keeps the rest", () => {
    const response = withCors(request("https://neemai.app"), Response.json({ ok: true }, { status: 201, headers: { Vary: "Accept" } }), origins);
    assert.equal(response.status, 201);
    assert.equal(response.headers.get("access-control-allow-origin"), "https://neemai.app");
    assert.equal(response.headers.get("vary"), "Accept, Origin");
    const untouched = withCors(request(), Response.json({ ok: true }), origins);
    assert.equal(untouched.headers.get("access-control-allow-origin"), null);
  });
});
