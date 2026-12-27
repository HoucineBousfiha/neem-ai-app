import assert from "node:assert/strict";
import { test } from "node:test";

import { type Area, deliverTo, EVERYWHERE, everyCity, isComplete, isOneCity, knownArea, onlyCity, parseArea, shownFirst, startingArea, toggleCity, writeArea } from "./area.ts";

test("an area reads back as it was written, in one spelling", () => {
  for (const word of ["casablanca", "casablanca.rabat.tangier", "casablanca.all", "al-hoceima.fes"]) assert.equal(writeArea(parseArea(word)), word);
  assert.equal(writeArea({ city: "fes", shown: ["tangier", "fes", "agadir"] }), "fes.agadir.tangier");
  assert.deepEqual(parseArea("casablanca"), onlyCity("casablanca"));
  assert.deepEqual(parseArea("fes.fes.rabat"), { city: "fes", shown: ["fes", "rabat"] });
});

test("what isn't an area means every city", () => {
  for (const value of [null, undefined, 3, "", "all", "all.casablanca", "Casa'; drop", "9", ".fes", {}]) assert.deepEqual(parseArea(value), EVERYWHERE);
  assert.deepEqual(parseArea("fes.<b>.rabat"), { city: "fes", shown: ["fes", "rabat"] });
  assert.deepEqual(parseArea(writeArea(EVERYWHERE)), EVERYWHERE);
});

test("ticking cities, with orders always going to one that is shown", () => {
  const casa = onlyCity("casablanca");
  const two = toggleCity(casa, "rabat");
  assert.deepEqual(two, { city: "casablanca", shown: ["casablanca", "rabat"] });
  assert.deepEqual(toggleCity(two, "casablanca"), { city: "rabat", shown: ["rabat"] });
  assert.deepEqual(toggleCity(two, "rabat"), casa);
  assert.deepEqual(toggleCity(everyCity(casa), "tangier"), onlyCity("tangier"));
  assert.deepEqual(toggleCity(everyCity(casa), "casablanca"), casa);
});

test("no city ticked is not a choice, and the next tick starts again", () => {
  const none = toggleCity(onlyCity("fes"), "fes");
  assert.equal(isComplete(none), false);
  assert.deepEqual(toggleCity(none, "rabat"), onlyCity("rabat"));
  assert.equal(isComplete(everyCity(none)), true);
  assert.equal(isComplete(EVERYWHERE), false);
});

test("another delivery city keeps what is shown", () => {
  assert.deepEqual(deliverTo(onlyCity("fes"), "rabat"), onlyCity("rabat"));
  assert.deepEqual(deliverTo({ city: "fes", shown: null }, "rabat"), { city: "rabat", shown: null });
  assert.deepEqual(deliverTo({ city: "fes", shown: ["fes", "rabat"] }, "rabat"), { city: "rabat", shown: ["fes", "rabat"] });
  assert.deepEqual(deliverTo({ city: "fes", shown: ["fes", "rabat"] }, "safi"), { city: "safi", shown: ["fes", "rabat", "safi"] });
});

test("a city Neem no longer serves leaves the choice", () => {
  const known = ["casablanca", "rabat", "fes"];
  const fine: Area = { city: "fes", shown: ["fes", "rabat"] };
  assert.equal(knownArea(fine, known, "casablanca"), fine);
  assert.deepEqual(knownArea({ city: "gone", shown: ["gone", "rabat"] }, known, "casablanca"), { city: "rabat", shown: ["rabat"] });
  assert.deepEqual(knownArea({ city: "fes", shown: ["fes", "gone"] }, known, "casablanca"), onlyCity("fes"));
  assert.deepEqual(knownArea(onlyCity("gone"), known, "casablanca"), { city: "casablanca", shown: null });
  assert.deepEqual(knownArea({ city: "gone", shown: null }, known, "casablanca"), { city: "casablanca", shown: null });
});

test("one city, and the cities looked at first", () => {
  assert.equal(isOneCity(onlyCity("fes")), true);
  assert.equal(isOneCity({ city: "fes", shown: null }), false);
  assert.equal(isOneCity({ city: "fes", shown: ["fes", "rabat"] }), false);
  assert.deepEqual(shownFirst(["agadir", "fes", "rabat"], { city: "safi", shown: ["safi", "rabat"] }), ["rabat", "agadir", "fes"]);
});

test("someone in a city sees its products, or every city's while no shop delivers there", () => {
  const cities = [{ id: "fes", shops: 2 }, { id: "oujda", shops: 0 }];
  assert.deepEqual(startingArea("fes", cities), onlyCity("fes"));
  assert.deepEqual(startingArea("oujda", cities), everyCity(onlyCity("oujda")));
  assert.deepEqual(startingArea("taza", cities), everyCity(onlyCity("taza")));
});
