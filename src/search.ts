// Finding places by name as one types, for the map's search bar (site/map/search.js): a place matches where its name or
// one of its other names starts with what was typed, or has a word that does, or else holds it anywhere; case and
// accents are ignored ("annuminas" finds Annúminas).

export interface Findable {
  name: string;
  // the other name shown with the name, and its other names besides
  alt?: string;
  also?: readonly string[];
  kind?: string;
}
export interface Found<T> {
  entry: T;
  // which name matched, and where in it (characters), for showing the match; alt: the other name that matched
  on: "name" | "alt";
  alt?: string;
  at: number;
  len: number;
}

// lower case, without accents, one character for each of the text's (so that places in it are places in the text)
export const fold = (s: string): string =>
  s
    .split("")
    .map((c) => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().charAt(0) || c)
    .join("");

// how well q (folded) matches one name: 0 at its start, 1 at the start of a word in it, 2 anywhere, or null
function grade(q: string, name: string): { rank: number; at: number } | null {
  const f = fold(name);
  if (f.startsWith(q)) return { rank: 0, at: 0 };
  let at = f.indexOf(q);
  if (at < 0) return null;
  for (let i = at; i >= 0; i = f.indexOf(q, i + 1)) if (/[\s'’-]/.test(f[i - 1] ?? "")) return { rank: 1, at: i };
  return { rank: 2, at };
}

const KIND_ORDER: Record<string, number> = { city: 0, town: 1 };

// the best matches for what was typed, at most `limit`: by how they match (the name before the other names, and of
// those the one shown first), then cities, then towns, then shorter names first
export function find<T extends Findable>(typed: string, entries: readonly T[], limit = 8): Found<T>[] {
  const q = fold(typed.trim().replace(/\s+/g, " "));
  if (!q) return [];
  const out: (Found<T> & { score: number })[] = [];
  for (const entry of entries) {
    const n = grade(q, entry.name);
    let a: ReturnType<typeof grade> = null, alt: string | undefined;
    for (const other of [entry.alt, ...(entry.also ?? [])]) {
      const g = other ? grade(q, other) : null;
      if (g && (!a || g.rank < a.rank)) [a, alt] = [g, other];
    }
    // the name wins a tie; another name only where it matches better
    const useAlt = a !== null && (n === null || a.rank < n.rank);
    const g = useAlt ? a : n;
    if (!g) continue;
    out.push({ entry, on: useAlt ? "alt" : "name", ...(useAlt ? { alt } : {}), at: g.at, len: q.length, score: g.rank * 2 + (useAlt ? 1 : 0) });
  }
  out.sort(
    (p, r) =>
      p.score - r.score ||
      (KIND_ORDER[p.entry.kind ?? ""] ?? 2) - (KIND_ORDER[r.entry.kind ?? ""] ?? 2) ||
      p.entry.name.length - r.entry.name.length ||
      p.entry.name.localeCompare(r.entry.name),
  );
  return out.slice(0, limit).map(({ score: _, ...f }) => f);
}
