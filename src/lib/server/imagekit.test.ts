/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { before, describe, it } from "node:test";

import { signedImageUrl, uploadAuth, userFolder } from "./imagekit.ts";

const KEY = "private_test_key";

before(() => {
  process.env.IMAGEKIT_PRIVATE_KEY = KEY;
  process.env.IMAGEKIT_PUBLIC_KEY = "public_test_key";
  process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/neem/";
});

describe("signed delivery URLs", () => {
  const path = "neem/users/user_1/simulations/s1/day-30.png";

  it("signs the path, transform and expiry with the private key (which never appears in the URL)", () => {
    const url = new URL(signedImageUrl(path, 1000));
    const expire = url.searchParams.get("ik-t")!;
    assert.equal(url.searchParams.get("tr"), "w-1080,c-at_max,q-80,f-auto");
    const expected = createHmac("sha1", KEY).update(`${path}?tr=w-1080,c-at_max,q-80,f-auto${expire}`).digest("hex");
    assert.equal(url.searchParams.get("ik-s"), expected);
    assert.ok(!url.href.includes(KEY));
  });

  it("gives the same URL all day, so caches keep hitting it", () => {
    const morning = Date.UTC(2026, 9, 16, 1);
    const evening = Date.UTC(2026, 9, 16, 23);
    assert.equal(signedImageUrl(path, 256, morning), signedImageUrl(path, 256, evening));
    assert.ok(Number(new URL(signedImageUrl(path, 256, evening)).searchParams.get("ik-t")) * 1000 > evening + 24 * 3600 * 1000);
  });
});

describe("upload auth", () => {
  it("signs token + expiry and points uploads at the user's own folder", () => {
    const auth = uploadAuth("user_42");
    assert.equal(auth.signature, createHmac("sha1", KEY).update(auth.token + String(auth.expire)).digest("hex"));
    assert.equal(auth.folder, `/${userFolder("user_42")}/scans`);
    assert.equal(auth.publicKey, "public_test_key");
    assert.ok(!JSON.stringify(auth).includes(KEY));
  });
});
