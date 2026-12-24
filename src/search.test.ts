import assert from "node:assert/strict";
import { test } from "node:test";
import { find, fold } from "./search.ts";

const places = [
  { name: "Michel Delving", kind: "town" },
  { name: "Minas Tirith", kind: "city" },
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
  assert.deepEqual([w?.entry.name, w?.on, w?.at], ["Weathertop", "alt", 5]);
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
