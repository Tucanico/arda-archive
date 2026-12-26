import assert from "node:assert/strict";
import { test } from "node:test";
import { byName, personInfo, sayLife } from "./people.ts";
import type { Dataset } from "./schema.ts";

const ta = (year: number, month?: number, day?: number) => ({ age: "third" as const, year, ...(month ? { month } : {}), ...(day ? { day } : {}) });
const sources = [{ work: "lotr", ref: "Book I, ch. 1" }];

test("a life in words: both years, or the one the sources give", () => {
  assert.equal(sayLife(ta(2948), ta(3019, 3, 15)), "TA 2948 to 15 March TA 3019");
  assert.equal(sayLife(ta(2968)), "Born TA 2968");
  assert.equal(sayLife(undefined, ta(2941)), "Died TA 2941");
  assert.equal(sayLife(), undefined);
});

test("a person as readers see them: names, kind, years, journeys and events earliest first, sources by title", () => {
  const data: Dataset = {
    works: [{ id: "lotr", title: "The Lord of the Rings", author: "J.R.R. Tolkien", published: 1954 }],
    places: [], features: [], regions: [],
    events: [
      { id: "late", name: "Late", kind: "battle", date: ta(3019, 3, 15), places: [], people: ["frodo", "sam"], summary: "s", sources },
      { id: "early", name: "Early", kind: "gathering", date: ta(3001, 9, 22), places: [], people: ["frodo"], summary: "s", sources },
      { id: "other", name: "Other", kind: "battle", date: ta(3019), places: [], people: ["sam"], summary: "s", sources },
    ],
    journeys: [
      { id: "on", name: "On", travellers: ["Frodo"], people: ["frodo"], summary: "s", sources, stops: [{ at: { x: 0, y: 0 }, date: ta(3019, 2, 26) }, { at: { x: 1, y: 1 }, date: ta(3019, 3, 25) }] },
      { id: "out", name: "Out", travellers: ["Frodo"], people: ["frodo"], summary: "s", sources, stops: [{ at: { x: 0, y: 0 }, date: ta(3018, 9, 23) }, { at: { x: 1, y: 1 } }] },
      { id: "none", name: "None", travellers: ["Tom"], summary: "s", sources, stops: [{ at: { x: 0, y: 0 } }, { at: { x: 1, y: 1 } }] },
    ],
    people: [
      { id: "sam", name: "Samwise Gamgee", kind: "hobbit", summary: "s", sources },
      { id: "frodo", name: "Frodo Baggins", names: [{ name: "Mr. Underhill", lang: "westron" }], kind: "hobbit", born: ta(2968), summary: "A hobbit.", sources },
    ],
  };
  assert.deepEqual(personInfo(data.people[1]!, data), {
    id: "frodo",
    name: "Frodo Baggins",
    names: [{ name: "Mr. Underhill", lang: "Westron" }],
    kind: "Hobbit",
    lived: "Born TA 2968",
    summary: "A hobbit.",
    journeys: [{ id: "out", name: "Out", when: "23 September TA 3018" }, { id: "on", name: "On", when: "26 February to 25 March TA 3019" }],
    events: [{ id: "early", name: "Early", when: "22 September TA 3001" }, { id: "late", name: "Late", when: "15 March TA 3019" }],
    sources: [{ title: "The Lord of the Rings", ref: "Book I, ch. 1" }],
  });
  assert.deepEqual(personInfo(data.people[0]!, data).events.map((e) => e.id), ["other", "late"]);
  assert.deepEqual([...data.people].sort(byName).map((p) => p.id), ["frodo", "sam"]);
});
