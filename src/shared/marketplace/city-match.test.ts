import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { matchCity } from "./city-match.ts";

const cities = [
  { id: "casablanca", names: { en: "Casablanca", fr: "Casablanca", ar: "الدار البيضاء" }, region: "Casablanca-Settat" },
  { id: "rabat", names: { en: "Rabat", fr: "Rabat", ar: "الرباط" }, region: "Rabat-Salé-Kénitra" },
  { id: "marrakech", names: { en: "Marrakesh", fr: "Marrakech", ar: "مراكش" }, region: "Marrakech-Safi" },
  { id: "fes", names: { en: "Fez", fr: "Fès", ar: "فاس" }, region: "Fès-Meknès" },
  { id: "el-jadida", names: { en: "El Jadida", fr: "El Jadida" }, region: "Casablanca-Settat" },
];

describe("city match", () => {
  it("matches the city by name in any language and spelling", () => {
    assert.equal(matchCity({ city: "Casablanca", isoCountryCode: "MA" }, cities), "casablanca");
    assert.equal(matchCity({ city: "Fès" }, cities), "fes");
    assert.equal(matchCity({ city: "Fez" }, cities), "fes");
    assert.equal(matchCity({ city: "Marrakesh" }, cities), "marrakech");
    assert.equal(matchCity({ city: "الرباط" }, cities), "rabat");
    assert.equal(matchCity({ city: "El Jadida" }, cities), "el-jadida");
  });

  it("finds a listed city inside a longer place name, then falls back to the region", () => {
    assert.equal(matchCity({ city: null, subregion: "Préfecture de Rabat" }, cities), "rabat");
    assert.equal(matchCity({ city: "Bouskoura", region: "Casablanca-Settat" }, cities), "casablanca");
  });

  it("says when the phone is abroad or the place is unknown", () => {
    assert.equal(matchCity({ city: "Paris", isoCountryCode: "FR" }, cities), "outside");
    assert.equal(matchCity({ city: "Nowhere", region: "Elsewhere" }, cities), null);
  });
});
