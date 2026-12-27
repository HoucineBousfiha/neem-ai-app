import assert from "node:assert/strict";
import { test } from "node:test";

import { LOCATED_CITIES, nearestCity } from "./nearest-city.ts";

const cities = LOCATED_CITIES.map((id) => ({ id }));
const at = (latitude: number, longitude: number) => nearestCity({ latitude, longitude }, cities);

test("a position is in the city nearest to it", () => {
  assert.equal(at(33.59, -7.65), "casablanca"); // Ain Diab
  assert.equal(at(33.7, -7.39), "mohammedia");
  assert.equal(at(34.0, -6.85), "rabat"); // Agdal
  assert.equal(at(34.04, -6.79), "sale");
  assert.equal(at(35.76, -5.83), "tangier");
  assert.equal(at(30.43, -9.57), "agadir");
  assert.equal(at(31.65, -8.05), "marrakech");
});

test("nowhere near a city, or outside Morocco, is no city", () => {
  assert.equal(at(36.01, -5.6), null); // Tarifa, Spain
  assert.equal(at(48.85, 2.35), null); // Paris
  assert.equal(at(29.7, -7.9), null); // the desert
});

test("only cities still served are found", () => {
  assert.equal(nearestCity({ latitude: 33.59, longitude: -7.65 }, [{ id: "mohammedia" }, { id: "unknown" }]), "mohammedia");
});
