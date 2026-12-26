import assert from "node:assert/strict";
import { test } from "node:test";
import { dayParam, timeline } from "./timeline.ts";
import type { Dataset } from "./schema.ts";

const ta = (year: number, month?: number, day?: number) => ({ age: "third" as const, year, ...(month ? { month } : {}), ...(day ? { day } : {}) });
const sources = [{ work: "lotr", ref: "x" }];

test("a day as the map's ?date= takes it, and none without the day", () => {
  assert.equal(dayParam(ta(3019, 3, 15)), "TA3019-03-15");
  assert.equal(dayParam({ age: "second", year: 3319 }), undefined);
  assert.equal(dayParam(ta(3019, 3)), undefined);
});

test("the timeline: events and journeys age by age and year by year, earliest first, each linked", () => {
  const data: Dataset = {
    works: [], features: [], regions: [], people: [],
    places: [
      { id: "edoras", name: "Edoras", type: "settlement", position: { x: 0, y: 0, confidence: "conjecture" }, summary: "s", sources },
      { id: "erebor", name: "Erebor", type: "settlement", position: { x: 0, y: 0, confidence: "conjecture" }, summary: "s", sources },
    ],
    events: [
      { id: "hornburg", name: "Hornburg", kind: "battle", date: ta(3019, 3, 3), end: ta(3019, 3, 4), places: ["edoras"], summary: "s", sources },
      { id: "five-armies", name: "Five Armies", kind: "battle", date: ta(2941), order: 2, places: ["erebor"], summary: "s", sources },
      { id: "smaug", name: "Smaug", kind: "other", date: ta(2941), order: 1, places: [], summary: "s", sources },
      { id: "downfall", name: "Downfall", kind: "destruction", date: { age: "second", year: 3319 }, places: [], summary: "s", sources },
    ],
    journeys: [
      { id: "there", name: "There", travellers: ["Bilbo"], summary: "s", sources, stops: [{ place: "edoras", date: ta(2941, 4, 28) }, { place: "erebor", date: ta(2942, 6, 22) }] },
      { id: "ride", name: "Ride", travellers: ["Théoden"], summary: "s", sources, stops: [{ at: { x: 1, y: 1 }, date: ta(3019, 3, 10) }, { place: "erebor", date: ta(3019, 3, 15) }] },
    ],
  };
  assert.deepEqual(timeline(data), [
    { age: "second", name: "The Second Age", years: [{ year: "SA 3319", items: [{ id: "downfall", name: "Downfall", kind: "Destruction", when: "", href: "/events/downfall" }] }] },
    {
      age: "third", name: "The Third Age", years: [
        {
          year: "TA 2941", items: [
            { id: "smaug", name: "Smaug", kind: "Event", when: "", href: "/events/smaug" },
            { id: "five-armies", name: "Five Armies", kind: "Battle", when: "", href: "/events/five-armies", where: "Erebor" },
            { id: "there", name: "There", kind: "Journey", when: "28 April TA 2941 to 22 June TA 2942", href: "/?journey=there", where: "Edoras to Erebor" },
          ],
        },
        {
          year: "TA 3019", items: [
            { id: "hornburg", name: "Hornburg", kind: "Battle", when: "3 to 4 March", href: "/events/hornburg", day: "/?date=TA3019-03-03", where: "Edoras" },
            { id: "ride", name: "Ride", kind: "Journey", when: "10 to 15 March", href: "/?journey=ride" },
          ],
        },
      ],
    },
  ]);
});

test("on the timeline, an event of about a year keeps its whole date, and one of about a day loses only the year", () => {
  const data: Dataset = {
    works: [], features: [], regions: [], people: [], places: [], journeys: [],
    events: [
      { id: "tower", name: "Tower", kind: "founding", date: { age: "second", year: 1000, approx: true }, places: [], summary: "s", sources },
      { id: "party", name: "Party", kind: "other", date: { ...ta(2941, 6, 30), approx: true }, places: [], summary: "s", sources },
    ],
  };
  assert.deepEqual(timeline(data).map((a) => a.years.map((y) => [y.year, y.items.map((i) => i.when)])), [[["SA 1000", ["c. SA 1000"]]], [["TA 2941", ["c. 30 June"]]]]);
});
