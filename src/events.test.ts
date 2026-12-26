import assert from "node:assert/strict";
import { test } from "node:test";
import { byDate, eventInfo, sayDays } from "./events.ts";
import type { ArdaEvent, Dataset } from "./schema.ts";

const ta = (year: number, month?: number, day?: number) => ({ age: "third" as const, year, ...(month ? { month } : {}), ...(day ? { day } : {}) });

test("an event's days in words: one day, days in one month or two, a year, ends in other years", () => {
  assert.equal(sayDays(ta(3018, 10, 25)), "25 October TA 3018");
  assert.equal(sayDays(ta(3019, 3, 3), ta(3019, 3, 4)), "3 to 4 March TA 3019");
  assert.equal(sayDays(ta(3019, 2, 29), ta(3019, 3, 1)), "29 February to 1 March TA 3019");
  assert.equal(sayDays(ta(2941)), "TA 2941");
  assert.equal(sayDays(ta(3018, 6, 20), ta(3018, 6, 20)), "20 June TA 3018");
  assert.equal(sayDays({ age: "second", year: 3434 }, { age: "second", year: 3441 }), "SA 3434 to SA 3441");
});

test("an event as the site tells it, and the events earliest first", () => {
  const e = (id: string, date: ArdaEvent["date"], name = id): ArdaEvent => ({ id, name, kind: "battle", date, places: ["helms-deep"], summary: "s", sources: [{ work: "lotr", ref: "Book III, ch. 7" }] });
  const data: Dataset = {
    works: [{ id: "lotr", title: "The Lord of the Rings", author: "J.R.R. Tolkien", published: 1954 }],
    places: [{ id: "helms-deep", name: "Helm's Deep", type: "fortress", position: { x: 0, y: 0, confidence: "conjecture" }, summary: "s", sources: [{ work: "lotr", ref: "x" }] }],
    features: [], regions: [], journeys: [],
    people: [{ id: "theoden", name: "Théoden", kind: "man", summary: "s", sources: [{ work: "lotr", ref: "x" }] }],
    events: [e("b", ta(3019, 3, 3)), e("a", ta(3019)), e("c", ta(2941)), { ...e("d", ta(2941)), order: 2 }, { ...e("e", ta(2941)), order: 1 }],
  };
  assert.deepEqual(eventInfo({ ...data.events[0]!, end: ta(3019, 3, 4), name: "Battle of the Hornburg", people: ["theoden"] }, data), {
    id: "b", name: "Battle of the Hornburg", kind: "Battle", when: "3 to 4 March TA 3019",
    places: [{ id: "helms-deep", name: "Helm's Deep" }], people: [{ id: "theoden", name: "Théoden" }], summary: "s", sources: [{ title: "The Lord of the Rings", ref: "Book III, ch. 7" }],
  });
  // in a year, those with an `order` in it, after any without
  assert.deepEqual([...data.events].sort(byDate).map((x) => x.id), ["c", "e", "d", "a", "b"]);
});
