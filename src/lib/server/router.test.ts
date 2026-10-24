import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { matchRoute } from "./route-match.ts";

const routesDir = new URL("./routes/", import.meta.url).pathname;
const routerSource = readFileSync(new URL("./router.ts", import.meta.url), "utf8");

const handlerFiles = (dir: string, prefix = ""): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? handlerFiles(join(dir, entry.name), `${prefix}${entry.name}/`)
      : entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")
        ? [`${prefix}${entry.name.slice(0, -3)}`]
        : [],
  );

describe("router table", () => {
  // The router can't be imported here (its routes need the database and env), so read its source.
  const imported = new Map([...routerSource.matchAll(/import \* as (\w+) from "\.\/routes\/([^"]+)";/g)].map((m) => [m[1], m[2]]));
  const entries = [...routerSource.matchAll(/\["([^"]+)", (\w+)\]/g)].map((m) => ({ pattern: m[1], module: m[2] }));

  it("imports every handler file in src/lib/server/routes", () => {
    assert.deepEqual([...imported.values()].sort(), handlerFiles(routesDir).sort());
  });

  it("serves each handler at the path its file names", () => {
    assert.equal(entries.length, imported.size);
    for (const { pattern, module } of entries) {
      const file = imported.get(module);
      assert.ok(file, `${pattern} uses ${module}, which isn't imported`);
      assert.equal(pattern, file.replace(/\[(\w+)\]/g, ":$1"));
    }
  });

  it("has no other +api files besides the catch-all", () => {
    const appApi = new URL("../../app/api/", import.meta.url).pathname;
    assert.deepEqual(readdirSync(appApi, { recursive: true }).sort(), ["[...path]+api.ts"]);
  });
});

describe("matchRoute", () => {
  const routes = [
    ["skin-profiles", "list"],
    ["skin-profiles/:id", "one"],
    ["skin-profiles/latest", "latest"],
    ["simulations/:id/retry", "retry"],
  ] as const;

  it("matches literal paths", () => {
    assert.deepEqual(matchRoute(routes, "skin-profiles"), { module: "list", params: {} });
  });

  it("captures and decodes parameters", () => {
    assert.deepEqual(matchRoute(routes, "simulations/a%20b/retry"), { module: "retry", params: { id: "a b" } });
  });

  it("prefers a literal segment over a parameter, whatever the order", () => {
    assert.deepEqual(matchRoute(routes, "skin-profiles/latest"), { module: "latest", params: {} });
    assert.deepEqual(matchRoute(routes, "skin-profiles/123"), { module: "one", params: { id: "123" } });
  });

  it("ignores a trailing slash", () => {
    assert.deepEqual(matchRoute(routes, "skin-profiles/"), { module: "list", params: {} });
  });

  it("returns null for unknown or partial paths and bad encodings", () => {
    assert.equal(matchRoute(routes, "nothing"), null);
    assert.equal(matchRoute(routes, "simulations/1"), null);
    assert.equal(matchRoute(routes, "skin-profiles/%E0%A4%A"), null);
  });
});
