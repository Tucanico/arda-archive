import { compareDates } from "./dates.ts";
import { byDate, sayDays } from "./events.ts";
import { sayDate, sayNames } from "./places.ts";
import type { ArdaDate, Dataset, Journey, Person } from "./schema.ts";

// A person entry as the site tells it to readers, on its page (site/pages/people/[id].astro) and in the list of them:
// their other names, what they are, their years, the journeys they go on and the events they take part in (both
// earliest first), and their sources by title.
export type PersonInfo = {
  id: string;
  name: string;
  names: { name: string; lang?: string; meaning?: string; when?: string }[];
  kind: string;
  lived?: string;
  summary: string;
  journeys: { id: string; name: string; when?: string }[];
  events: { id: string; name: string; when: string }[];
  sources: { title: string; ref: string; note?: string }[];
};

const KIND: Record<string, string> = { hobbit: "Hobbit", man: "Of Men", elf: "Elf", dwarf: "Dwarf", wizard: "Wizard", maia: "Maia", ent: "Ent", dragon: "Dragon" };

// A life in words: "TA 2948 to 15 March TA 3019", "Born TA 2968", "Died TA 2941".
export function sayLife(born?: ArdaDate, died?: ArdaDate): string | undefined {
  if (born && died) return `${sayDate(born)} to ${sayDate(died)}`;
  if (born) return `Born ${sayDate(born)}`;
  if (died) return `Died ${sayDate(died)}`;
  return undefined;
}

// a journey's first and last dated stops
const dated = (j: Journey) => j.stops.flatMap((s) => (s.date ? [s.date] : []));

export function personInfo(p: Person, data: Dataset): PersonInfo {
  const title = new Map(data.works.map((w) => [w.id, w.title]));
  const lived = sayLife(p.born, p.died);
  const journeys = data.journeys
    .filter((j) => j.people?.includes(p.id))
    .map((j) => ({ j, d: dated(j) }))
    .sort((a, b) => (a.d[0] && b.d[0] ? compareDates(a.d[0], b.d[0]) : 0) || a.j.name.localeCompare(b.j.name, "en"))
    .map(({ j, d }) => ({ id: j.id, name: j.name, ...(d[0] ? { when: sayDays(d[0], d[d.length - 1]) } : {}) }));
  return {
    id: p.id,
    name: p.name,
    names: sayNames(p.names),
    kind: KIND[p.kind] ?? p.kind,
    ...(lived ? { lived } : {}),
    summary: p.summary,
    journeys,
    events: data.events
      .filter((e) => e.people?.includes(p.id))
      .sort(byDate)
      .map((e) => ({ id: e.id, name: e.name, when: sayDays(e.date, e.end) })),
    sources: p.sources.map((s) => ({ title: title.get(s.work) ?? s.work, ref: s.ref, ...(s.note ? { note: s.note } : {}) })),
  };
}

// The people by name, as the list of them shows them.
export const byName = (a: Person, b: Person): number => a.name.localeCompare(b.name, "en");
