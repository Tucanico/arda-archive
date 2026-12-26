import { compareDates } from "./dates.ts";
import { sayDate } from "./places.ts";
import type { ArdaDate, ArdaEvent, Dataset } from "./schema.ts";

// An event entry as the site tells it to readers, on its page (site/pages/events/[id].astro) and in the list of
// them: its kind, its day or days, its places and people (with their names, for the links), and its sources by title.
export type EventInfo = {
  id: string;
  name: string;
  kind: string;
  when: string;
  places: { id: string; name: string }[];
  people: { id: string; name: string }[];
  summary: string;
  sources: { title: string; ref: string; note?: string }[];
};

const KIND: Record<string, string> = { battle: "Battle", founding: "Founding", destruction: "Destruction", gathering: "Gathering", other: "Event" };

// An event's day or days in words: "25 October TA 3018", "3 to 4 March TA 3019", "29 February to 1 March TA 3019",
// "TA 2941"; ends in different years are said whole.
export function sayDays(date: ArdaDate, end?: ArdaDate): string {
  if (!end || compareDates(date, end) === 0) return sayDate(date);
  const sameYear = date.age === end.age && date.year === end.year && !date.approx && !end.approx;
  if (sameYear && date.day !== undefined && end.day !== undefined && date.month !== undefined && end.month !== undefined) {
    const last = sayDate(end);
    return date.month === end.month ? `${date.day} to ${last}` : `${sayDate(date).replace(/ \S+ \d+$/, "")} to ${last}`;
  }
  return `${sayDate(date)} to ${sayDate(end)}`;
}

export function eventInfo(e: ArdaEvent, data: Dataset): EventInfo {
  const title = new Map(data.works.map((w) => [w.id, w.title])), name = new Map(data.places.map((p) => [p.id, p.name]));
  const who = new Map(data.people.map((p) => [p.id, p.name]));
  return {
    id: e.id,
    name: e.name,
    kind: KIND[e.kind] ?? e.kind,
    when: sayDays(e.date, e.end),
    places: e.places.map((id) => ({ id, name: name.get(id) ?? id })),
    people: (e.people ?? []).map((id) => ({ id, name: who.get(id) ?? id })),
    summary: e.summary,
    sources: e.sources.map((s) => ({ title: title.get(s.work) ?? s.work, ref: s.ref, ...(s.note ? { note: s.note } : {}) })),
  };
}

// The events earliest first (by their first day; one known only by its year before the dated ones of that year), those
// that share a date in their `order` (one without coming first), then by name.
export const byDate = (a: ArdaEvent, b: ArdaEvent): number =>
  compareDates(a.date, b.date) || (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, "en");
