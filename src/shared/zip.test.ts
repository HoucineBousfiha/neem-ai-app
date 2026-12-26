/// <reference types="node" />
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { crc32, zip } from "./zip.ts";

describe("zip", () => {
  it("has the standard checksum", () => {
    assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
    assert.equal(crc32(new Uint8Array()), 0);
  });

  it("makes an archive unzip accepts, with the same bytes and names", () => {
    const photo = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) % 256);
    const files = [
      { name: "neem-data.json", bytes: new TextEncoder().encode('{"a":"é ع"}') },
      { name: "photos/scan-1.jpg", bytes: photo },
      { name: "empty.txt", bytes: new Uint8Array() },
    ];
    const dir = mkdtempSync(join(tmpdir(), "neem-zip-"));
    const path = join(dir, "copy.zip");
    writeFileSync(path, Buffer.concat(zip(files, new Date(2026, 11, 26, 10, 30))));
    assert.match(execFileSync("unzip", ["-t", path], { encoding: "utf8" }), /No errors detected/);
    execFileSync("unzip", ["-q", path, "-d", dir]);
    for (const { name, bytes } of files) assert.deepEqual(new Uint8Array(readFileSync(join(dir, name))), bytes);
  });
});
