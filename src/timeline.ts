import { compareDates, formatDate } from "./dates.ts";
import { sayDays } from "./events.ts";
import type { Age, ArdaDate, Dataset } from "./schema.ts";

// The timeline (site/pages/timeline.astro): every event and journey, age by age and year by year, earliest first. Each
// item says what it is, when within its year (or in full, for one that runs into another), where, and links to its
// page (an event's) or to the map that starts it (a journey's); an event whose day is known has its day as a link to
// the map on that day too (?date=, which lotrproject.js reads).
export type TimelineItem = { id: string; name: string; kind: string; when: string; href: string; day?: string; where?: string };
export type TimelineYear = { year: string; items: TimelineItem[] };
export type TimelineAge = { age: Age; name: string; years: TimelineYear[] };

const AGE_NAME: Record<Age, string> = {
  lamps: "The Years of the Lamps", trees: "The Years of the Trees", first: "The First Age",
  second: "The Second Age", third: "The Third Age", fourth: "The Fourth Age",
};
const KIND: Record<string, string> = { battle: "Battle", founding: "Founding", destruction: "Destruction", gathering: "Gathering", other: "Event" };

// A day as the map's ?date= takes it: "TA3019-03-15" (none for a date without its day).
export function dayParam(d: ArdaDate): string | undefined {
  if (d.month === undefined || d.day === undefined) return undefined;
  return formatDate({ age: d.age, year: d.year, month: d.month, day: d.day }).replace(" ", "");
}

export function timeline(data: Dataset): TimelineAge[] {
  const place = new Map(data.places.map((p) => [p.id, p.name]));
  type Entry = { start: ArdaDate; order: number; item: TimelineItem; end?: ArdaDate };
  const entries: Entry[] = [];
  for (const e of data.events) {
    const where = e.places.map((id) => place.get(id) ?? id).join(", ");
    // the map marks an event on its day where it has one of its places (all place entries are on the main map)
    const day = e.places.length ? dayParam(e.date) : undefined;
    entries.push({
      start: e.date, order: e.order ?? 0, ...(e.end ? { end: e.end } : {}),
      item: { id: e.id, name: e.name, kind: KIND[e.kind] ?? e.kind, when: sayDays(e.date, e.end), href: `/events/${e.id}`, ...(day ? { day: `/?date=${day}` } : {}), ...(where ? { where } : {}) },
    });
  }
  for (const j of data.journeys) {
    const dates = j.stops.flatMap((s) => (s.date ? [s.date] : []));
    const first = dates[0], last = dates[dates.length - 1];
    if (!first || !last) continue;
    const a = j.stops[0]?.place, b = j.stops[j.stops.length - 1]?.place;
    const where = a && b ? `${place.get(a) ?? a} to ${place.get(b) ?? b}` : undefined;
    entries.push({ start: first, order: 0, end: last, item: { id: j.id, name: j.name, kind: "Journey", when: sayDays(first, last), href: `/?journey=${j.id}`, ...(where ? { where } : {}) } });
  }
  entries.sort((p, q) => compareDates(p.start, q.start) || p.order - q.order || p.item.name.localeCompare(q.item.name, "en"));
  const ages: TimelineAge[] = [];
  for (const { start, item, end } of entries) {
    let age = ages[ages.length - 1];
    if (age?.age !== start.age) ages.push((age = { age: start.age, name: AGE_NAME[start.age], years: [] }));
    const year = formatDate({ age: start.age, year: start.year });
    let y = age.years[age.years.length - 1];
    if (y?.year !== year) age.years.push((y = { year, items: [] }));
    // within its year, the year left unsaid, unless it ends in another, or all that is left is "c." (about that year)
    const sameYear = !end || (end.age === start.age && end.year === start.year);
    const short = item.when.replace(new RegExp(`\\s*${year}$`), "");
    y.items.push(sameYear && short !== "c." ? { ...item, when: short } : item);
  }
  return ages;
}
