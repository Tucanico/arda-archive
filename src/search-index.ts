import { byDate, sayDays } from "./events.ts";
import type { Dataset } from "./schema.ts";

// What the map's search bar finds besides the places and names on the map (site/map/search.js, from /search.json): the
// people, by name and their other names, and the events, by name and any other names, each with its kind and its date in
// words and its places. The map sends a person to their page, and an event to its day on the map where it marks it there,
// else to its place's card where it has one on that map, else to its page.
export type SearchIndex = {
  people: { id: string; name: string; also: string[] }[];
  events: { id: string; name: string; also: string[]; kind: string; when: string; places: string[] }[];
};

export function searchIndex(data: Dataset): SearchIndex {
  return {
    people: data.people.map((p) => ({ id: p.id, name: p.name, also: (p.names ?? []).map((n) => n.name) })),
    events: [...data.events].sort(byDate).map((e) => ({ id: e.id, name: e.name, also: (e.names ?? []).map((n) => n.name), kind: e.kind, when: sayDays(e.date, e.end), places: e.places })),
  };
}
