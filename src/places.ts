import { compareDates, formatDate } from "./dates.ts";
import { byDate, sayDays } from "./events.ts";
import type { ArdaDate, Dataset, Place } from "./schema.ts";

// A place entry as the site tells it to readers, on its page (site/pages/places/[id].astro) and in its card on the map
// (site/map/card.js, from /places.json): its other names, kind, years, how it was placed, sources by title, the
// journeys and events that name it (the events earliest first, each with its whole span), and the people who come there on those journeys or
// take part in those events (by name).
export type PlaceInfo = {
  id: string;
  name: string;
  names: { name: string; lang?: string; meaning?: string; when?: string }[];
  kind: string;
  when?: string;
  placed: string;
  summary: string;
  sources: { title: string; ref: string; note?: string }[];
  journeys: { id: string; name: string; who: string; when?: string; note?: string }[];
  events: { id: string; name: string; kind: string; when: string }[];
  people: { id: string; name: string }[];
};

const LANG: Record<string, string> = {
  english: "English", westron: "Westron", quenya: "Quenya", sindarin: "Sindarin", telerin: "Telerin", nandorin: "Nandorin",
  khuzdul: "Khuzdul", adunaic: "Adûnaic", "black-speech": "Black Speech",
};
const KIND: Record<string, string> = {
  settlement: "Settlement", city: "City", fortress: "Fortress", tower: "Tower", dwelling: "Dwelling", inn: "Inn", bridge: "Bridge",
  ford: "Ford", pass: "Pass", peak: "Peak", hill: "Hill", island: "Island", haven: "Haven", cave: "Cave", gate: "Gate", landmark: "Landmark",
};
// how sure its point is (src/schema.ts, CONFIDENCE)
const PLACED: Record<string, string> = {
  stated: "Placed where the books put it.",
  inferred: "Placed from the distances, directions and travel times the books give.",
  conjecture: "Placed by eye, where the books' words and maps allow.",
  guess: "The books put it only in a land or area; the point on the map is ours.",
};
// the Tale of Years' months, as the map's date card names them
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// A date in words: "29 September TA 3021", "TA 3021", "c. 30 June TA 2941".
export function sayDate(d: ArdaDate): string {
  const year = formatDate({ age: d.age, year: d.year }), month = d.month === undefined ? "" : `${MONTHS[d.month - 1] ?? ""} `;
  return `${d.approx ? "c. " : ""}${d.day === undefined ? "" : `${d.day} `}${month}${year}`;
}
// A span in words, as a place's years: "From SA 1697", "Until TA 1409", "SA 1697 to TA 1409".
export function saySpan(from?: ArdaDate, to?: ArdaDate): string | undefined {
  if (from && to) return `${sayDate(from)} to ${sayDate(to)}`;
  if (from) return `From ${sayDate(from)}`;
  if (to) return `Until ${sayDate(to)}`;
  return undefined;
}

// An entry's other names as readers see them: the language by name ("other" left unsaid), the meaning, and when used.
export function sayNames(names: NonNullable<Place["names"]> = []): PlaceInfo["names"] {
  return names.map((n) => {
    const when = saySpan(n.period?.from, n.period?.to), lang = LANG[n.lang];
    return { name: n.name, ...(lang ? { lang } : {}), ...(n.meaning ? { meaning: n.meaning } : {}), ...(when ? { when } : {}) };
  });
}

export function placeInfo(p: Place, data: Dataset): PlaceInfo {
  const title = new Map(data.works.map((w) => [w.id, w.title]));
  const here = new Set([
    ...data.journeys.filter((j) => j.stops.some((s) => s.place === p.id)).flatMap((j) => j.people ?? []),
    ...data.events.filter((e) => e.places.includes(p.id)).flatMap((e) => e.people ?? []),
  ]);
  const info: PlaceInfo = {
    id: p.id,
    name: p.name,
    names: sayNames(p.names),
    kind: KIND[p.type] ?? p.type,
    placed: PLACED[p.position.confidence] ?? "",
    summary: p.summary,
    sources: p.sources.map((s) => ({ title: title.get(s.work) ?? s.work, ref: s.ref, ...(s.note ? { note: s.note } : {}) })),
    // earliest first: by the day they come there, or where that isn't given, their first; those with neither last
    journeys: data.journeys
      .flatMap((j) => {
        const stop = j.stops.find((s) => s.place === p.id);
        if (!stop) return [];
        const at = stop.date ?? j.stops.find((s) => s.date)?.date;
        return [{ at, info: { id: j.id, name: j.name, who: j.travellers.join(", "), ...(stop.date ? { when: sayDate(stop.date) } : {}), ...(stop.note ? { note: stop.note } : {}) } }];
      })
      .sort((a, b) => (a.at && b.at ? compareDates(a.at, b.at) : a.at ? -1 : b.at ? 1 : 0) || a.info.name.localeCompare(b.info.name, "en"))
      .map((x) => x.info),
    events: data.events
      .filter((e) => e.places.includes(p.id))
      .sort(byDate)
      .map((e) => ({ id: e.id, name: e.name, kind: e.kind, when: sayDays(e.date, e.end) })),
    people: data.people
      .filter((x) => here.has(x.id))
      .sort((a, b) => a.name.localeCompare(b.name, "en"))
      .map((x) => ({ id: x.id, name: x.name })),
  };
  const when = saySpan(p.existed?.from, p.existed?.to);
  if (when) info.when = when;
  return info;
}
