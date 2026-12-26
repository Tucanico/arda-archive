import assert from "node:assert/strict";
import { test } from "node:test";
import { searchIndex } from "./search-index.ts";
import type { Dataset } from "./schema.ts";

const src = [{ work: "lotr", ref: "x" }];
const data: Dataset = {
  works: [],
  places: [],
  features: [],
  regions: [],
  events: [
    { id: "pelennor", name: "Battle of the Pelennor Fields", kind: "battle", date: { age: "third", year: 3019, month: 3, day: 15 }, places: ["minas-tirith"], summary: "x", sources: src },
    { id: "siege", name: "The siege", kind: "battle", date: { age: "second", year: 3434 }, end: { age: "second", year: 3441 }, places: [], summary: "x", sources: src },
  ],
  journeys: [],
  people: [{ id: "aragorn", name: "Aragorn", names: [{ name: "Strider", lang: "westron" }], kind: "man", summary: "x", sources: src }],
};

test("the search finds people by all their names, and events earliest first with their dates in words and places", () => {
  assert.deepEqual(searchIndex(data), {
    people: [{ id: "aragorn", name: "Aragorn", also: ["Strider"] }],
    events: [
      { id: "siege", name: "The siege", also: [], kind: "battle", when: "SA 3434 to SA 3441", places: [] },
      { id: "pelennor", name: "Battle of the Pelennor Fields", also: [], kind: "battle", when: "15 March TA 3019", places: ["minas-tirith"] },
    ],
  });
});
