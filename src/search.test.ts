import assert from "node:assert/strict";
import { test } from "node:test";
import { find, fold } from "./search.ts";

const places = [
  { name: "Michel Delving", kind: "town" },
  { name: "Minas Tirith", also: ["Minas Anor"], kind: "city" },
  { name: "Min-Rimmon", kind: "site" },
  { name: "Grey Havens", alt: "Mithlond", kind: "city" },
  { name: "Annúminas", kind: "city" },
  { name: "Weathertop", alt: "Amon Sûl", kind: "site" },
  { name: "Amon Hen", kind: "site" },
  { name: "Dol Amroth", kind: "city" },
];
const names = (typed: string) => find(typed, places).map((f) => f.entry.name);

test("fold drops case and accents and keeps one character for each", () => {
  assert.equal(fold("Annúminas"), "annuminas");
  assert.equal(fold("Amon Sûl").length, "Amon Sûl".length);
});

test("a name's start comes first, then a word's start, then anywhere; cities before towns", () => {
  assert.deepEqual(names("mi"), ["Minas Tirith", "Michel Delving", "Min-Rimmon", "Grey Havens", "Annúminas"]);
  assert.deepEqual(names("rimmon"), ["Min-Rimmon"]);
  assert.deepEqual(names("amon"), ["Amon Hen", "Weathertop"]);
});

test("another name finds the place, and says where it matched", () => {
  const [f] = find("mithl", places);
  assert.equal(f?.entry.name, "Grey Havens");
  assert.deepEqual([f?.on, f?.at, f?.len], ["alt", 0, 5]);
  const [w] = find("sul", places);
  assert.deepEqual([w?.entry.name, w?.on, w?.alt, w?.at], ["Weathertop", "alt", "Amon Sûl", 5]);
});

test("names besides the one shown find the place too, and say which matched", () => {
  const [f] = find("anor", places);
  assert.deepEqual([f?.entry.name, f?.on, f?.alt, f?.at], ["Minas Tirith", "alt", "Minas Anor", 6]);
  // the name itself still wins where both match as well
  const [m] = find("minas", places);
  assert.deepEqual([m?.entry.name, m?.on, m?.alt], ["Minas Tirith", "name", undefined]);
});

test("accents and spaces typed are ignored; nothing typed finds nothing", () => {
  assert.deepEqual(names("ANNUMINAS"), ["Annúminas"]);
  assert.deepEqual(names("  minas   tir "), ["Minas Tirith"]);
  assert.deepEqual(names("   "), []);
  assert.deepEqual(names("xyz"), []);
});

test("at most the limit", () => {
  assert.equal(find("a", places, 3).length, 3);
});
