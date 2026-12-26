import assert from "node:assert/strict";
import { test } from "node:test";
import { placeInfo, sayDate } from "./places.ts";
import type { Dataset } from "./schema.ts";

const data: Dataset = {
  works: [{ id: "lotr", title: "The Lord of the Rings", author: "J.R.R. Tolkien", published: 1954 }],
  places: [
    {
      id: "grey-havens",
      name: "Grey Havens",
      names: [
        { name: "Mithlond", lang: "sindarin", meaning: "grey haven" },
        { name: "the Havens", lang: "other", period: { from: { age: "third", year: 1 } } },
      ],
      type: "haven",
      position: { x: -168.6, y: -10.4, confidence: "conjecture" },
      existed: { from: { age: "second", year: 1 } },
      summary: "Círdan's harbour.",
      sources: [{ work: "lotr", ref: "Book VI, ch. 9", note: "Frodo sails." }],
    },
    {
      id: "bree",
      name: "Bree",
      type: "settlement",
      position: { x: 140, y: -2, confidence: "guess" },
      summary: "A village.",
      sources: [{ work: "lotr", ref: "Book I, ch. 9" }],
    },
  ],
  features: [],
  regions: [],
  events: [
    { id: "sailing", name: "The last ship", kind: "other", date: { age: "third", year: 3021, month: 9, day: 29 }, end: { age: "third", year: 3021, month: 9, day: 30 }, places: ["grey-havens"], people: ["gandalf", "frodo"], summary: "x", sources: [{ work: "lotr", ref: "x" }] },
    { id: "founding", name: "The founding", kind: "founding", date: { age: "second", year: 1 }, places: ["grey-havens"], summary: "x", sources: [{ work: "lotr", ref: "x" }] },
  ],
  journeys: [
    {
      id: "west", name: "To the West", travellers: ["Frodo", "Bilbo"], people: ["frodo", "bilbo"], summary: "x", sources: [{ work: "lotr", ref: "x" }],
      stops: [{ place: "bree" }, { place: "grey-havens", date: { age: "third", year: 3021, month: 9 }, note: "They sail." }],
    },
    { id: "wander", name: "Wander", travellers: ["Tom"], summary: "x", sources: [{ work: "lotr", ref: "x" }], stops: [{ place: "bree" }, { at: { x: 1, y: 1 } }] },
    {
      id: "home", name: "Home", travellers: ["Frodo"], summary: "x", sources: [{ work: "lotr", ref: "x" }],
      stops: [{ at: { x: 1, y: 1 } }, { place: "bree", date: { age: "third", year: 3019, month: 10, day: 28 } }],
    },
  ],
  people: [
    { id: "frodo", name: "Frodo Baggins", kind: "hobbit", summary: "x", sources: [{ work: "lotr", ref: "x" }] },
    { id: "bilbo", name: "Bilbo Baggins", kind: "hobbit", summary: "x", sources: [{ work: "lotr", ref: "x" }] },
    { id: "gandalf", name: "Gandalf", kind: "wizard", summary: "x", sources: [{ work: "lotr", ref: "x" }] },
    { id: "tom", name: "Tom Bombadil", kind: "maia", summary: "x", sources: [{ work: "lotr", ref: "x" }] },
  ],
};

test("a date in words gives the day and the month by name where it has them", () => {
  assert.equal(sayDate({ age: "third", year: 3021, month: 9, day: 29 }), "29 September TA 3021");
  assert.equal(sayDate({ age: "third", year: 3021, month: 9 }), "September TA 3021");
  assert.equal(sayDate({ age: "second", year: 1697, approx: true }), "c. SA 1697");
  assert.equal(sayDate({ age: "third", year: 2941, month: 6, day: 30, approx: true }), "c. 30 June TA 2941");
});

test("a place entry as readers see it: names, kind, years, how it was placed, sources by title, journeys, events and people", () => {
  const [havens, bree] = data.places.map((p) => placeInfo(p, data));
  assert.deepEqual(havens, {
    id: "grey-havens",
    name: "Grey Havens",
    names: [{ name: "Mithlond", lang: "Sindarin", meaning: "grey haven" }, { name: "the Havens", when: "From TA 1" }],
    kind: "Haven",
    when: "From SA 1",
    placed: "Placed by eye, where the books' words and maps allow.",
    summary: "Círdan's harbour.",
    sources: [{ title: "The Lord of the Rings", ref: "Book VI, ch. 9", note: "Frodo sails." }],
    journeys: [{ id: "west", name: "To the West", who: "Frodo, Bilbo", when: "September TA 3021", note: "They sail." }],
    // earliest first, whatever the order of the entries, each with its whole span
    events: [{ id: "founding", name: "The founding", kind: "founding", when: "SA 1" }, { id: "sailing", name: "The last ship", kind: "other", when: "29 to 30 September TA 3021" }],
    // from its journeys and events, each once, by name
    people: [{ id: "bilbo", name: "Bilbo Baggins" }, { id: "frodo", name: "Frodo Baggins" }, { id: "gandalf", name: "Gandalf" }],
  });
  assert.equal(bree?.when, undefined);
  assert.equal(bree?.placed, "The books put it only in a land or area; the point on the map is ours.");
  // earliest first: by the day there, else the journey's first day, and those with neither last
  assert.deepEqual(bree?.journeys, [
    { id: "home", name: "Home", who: "Frodo", when: "28 October TA 3019" },
    { id: "west", name: "To the West", who: "Frodo, Bilbo" },
    { id: "wander", name: "Wander", who: "Tom" },
  ]);
  // a journey without people's links names no one
  assert.deepEqual(bree?.people, [{ id: "bilbo", name: "Bilbo Baggins" }, { id: "frodo", name: "Frodo Baggins" }]);
});
