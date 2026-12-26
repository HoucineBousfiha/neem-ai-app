/// <reference types="node" />
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { dataCopyEmail } from "./data-copy-email.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

// Tables with a person's id that their copy leaves out, and why.
const LEFT_OUT: Record<string, string> = {
  admins: "Neem's own team, not a person's data",
  data_copies: "the links to these copies",
};

describe("a copy of my data", () => {
  it("reads every table that holds a person's id", () => {
    const tables = [...source("../../db/schema.ts").matchAll(/pgTable\(\s*"(\w+)"([\s\S]*?)(?=pgTable\(|$)/g)].filter(([, , body]) => body.includes('text("user_id")')).map(([, name]) => name);
    assert.ok(tables.length > 20, "the schema was not understood");
    const query = source("./data-copy.ts");
    const missing = tables.filter((name) => !LEFT_OUT[name] && !new RegExp(`(from|join) ${name}\\b`).test(query));
    assert.deepEqual(missing, [], "Add these to readDataCopy, or to LEFT_OUT with the reason");
  });

  it("the email says how long the link works, in each language", () => {
    for (const language of ["en", "fr", "ar"] as const) {
      const email = dataCopyEmail({ language, firstName: "<b>", url: "https://neemai.app/my-data#key", days: 3 });
      assert.match(email.text, /3/);
      assert.ok(email.text.includes("https://neemai.app/my-data#key") && email.html.includes('href="https://neemai.app/my-data#key"'));
      assert.ok(!email.html.includes("<b>"), "names are escaped");
      assert.ok(!/\{\{/.test(email.html + email.text), "nothing left to fill in");
    }
  });
});
