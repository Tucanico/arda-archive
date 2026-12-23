import assert from "node:assert/strict";
import { test } from "node:test";
import { compareDates, dayNumber, formatDate, isWithin, spansOverlap } from "./dates.ts";

test("compareDates orders by age before year", () => {
  assert.ok(compareDates({ age: "second", year: 3441 }, { age: "third", year: 1 }) < 0);
  assert.ok(compareDates({ age: "third", year: 3018, month: 10 }, { age: "third", year: 3018, month: 9 }) > 0);
  assert.equal(compareDates({ age: "first", year: 1 }, { age: "first", year: 1 }), 0);
});

test("formatDate uses the usual abbreviations", () => {
  assert.equal(formatDate({ age: "third", year: 3018, month: 10, day: 6 }), "TA 3018-10-06");
  assert.equal(formatDate({ age: "second", year: 1697, approx: true }), "c. SA 1697");
});

test("isWithin treats unknown ends as open", () => {
  const span = { from: { age: "third" as const, year: 1601 } };
  assert.ok(isWithin({ age: "third", year: 3001 }, span));
  assert.ok(!isWithin({ age: "third", year: 1600 }, span));
  assert.ok(isWithin({ age: "first", year: 1 }, undefined));
});

test("spansOverlap: touching spans don't overlap, open spans do", () => {
  const ta = (year: number) => ({ age: "third" as const, year });
  assert.ok(!spansOverlap({ to: ta(1601) }, { from: ta(1601) }));
  assert.ok(spansOverlap({ to: ta(1700) }, { from: ta(1601) }));
  assert.ok(spansOverlap(undefined, { from: ta(1601) }));
});

test("dayNumber counts days, thirty to a month, in the order of the dates", () => {
  assert.equal(dayNumber({ age: "third", year: 3019, month: 3, day: 1 }) - dayNumber({ age: "third", year: 3019, month: 2, day: 30 }), 1);
  assert.equal(dayNumber({ age: "third", year: 3019 }), dayNumber({ age: "third", year: 3019, month: 1, day: 1 }));
  assert.ok(dayNumber({ age: "second", year: 3441, month: 12, day: 30 }) < dayNumber({ age: "third", year: 1 }));
});
