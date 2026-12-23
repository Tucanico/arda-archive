import { AGES, type Age, type ArdaDate, type Span } from "./schema.ts";

// The last year of each age, from the Tale of Years. The First Age has none here: its last year
// differs between Tolkien's chronologies.
export const LAST_YEAR: Partial<Record<Age, number>> = { second: 3441, third: 3021 };

const LABEL: Record<Age, string> = {
  lamps: "YL",
  trees: "YT",
  first: "FA",
  second: "SA",
  third: "TA",
  fourth: "FoA",
};

// A missing month or day sorts before every known one in the same year.
export function compareDates(a: ArdaDate, b: ArdaDate): number {
  return (
    AGES.indexOf(a.age) - AGES.indexOf(b.age) ||
    a.year - b.year ||
    (a.month ?? 0) - (b.month ?? 0) ||
    (a.day ?? 0) - (b.day ?? 0)
  );
}

export function formatDate(d: ArdaDate): string {
  const parts = [`${LABEL[d.age]} ${d.year}`];
  if (d.month !== undefined) parts.push(String(d.month).padStart(2, "0"));
  if (d.day !== undefined) parts.push(String(d.day).padStart(2, "0"));
  return (d.approx ? "c. " : "") + parts.join("-");
}

// A date as a count of days, for the map page to compare dates and step through them: 360 to a year, the Shire's
// twelve months of thirty days, and the ages far apart. A missing month or day counts as the first.
export function dayNumber(d: ArdaDate): number {
  return (AGES.indexOf(d.age) * 100000 + d.year) * 360 + ((d.month ?? 1) - 1) * 30 + (d.day ?? 1) - 1;
}

// Unknown ends count as open, so they never make a date fall outside.
export function isWithin(date: ArdaDate, span: Span | undefined): boolean {
  if (!span) return true;
  if (span.from && compareDates(date, span.from) < 0) return false;
  if (span.to && compareDates(date, span.to) > 0) return false;
  return true;
}

// Spans that only touch (one ends in the year the next begins) don't overlap: a border redrawn in
// TA 1601 ends one version and starts the next in that same year.
export function spansOverlap(a: Span | undefined, b: Span | undefined): boolean {
  const aStartsBeforeBEnds = !a?.from || !b?.to || compareDates(a.from, b.to) < 0;
  const bStartsBeforeAEnds = !b?.from || !a?.to || compareDates(b.from, a.to) < 0;
  return aStartsBeforeBEnds && bStartsBeforeAEnds;
}
