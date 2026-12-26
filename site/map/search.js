// ours: the search bar on the map (site/components/ArdaMap.astro). It finds the places with a marker on this map as
// the map shows them (guessed places only with that switch on, and with a date set only those that stood then), and
// the names the map writes over its lands, realms, woods, hills, waters and seas and along its mountain ranges, by their
// names and all their other names, as one types (src/search.ts); choosing one sends it to go(), which flies there and rings a
// place's marker. It finds people and events too, by their names (more(): fetched the first time the bar is used),
// each with what choosing it does (go). Up and down move through the list, Enter chooses, Escape closes the list and
// then empties the bar.
// The directions' From and To fields (site/map/directions.js) find them the same way (autocomplete).
import { find } from "../../src/search.ts";

const KIND = { city: "City", town: "Town", realm: "Realm", land: "Land", district: "Land", forest: "Forest", hills: "Hills", peak: "Peak", range: "Mountains", water: "Water", sea: "Sea", person: "Person", battle: "Battle", event: "Event" };

// what can be found among the labels: the places, and the names of areas and ranges (not those along rivers and roads),
// a name written twice (a range named along two of its lines) once
function findable(items) {
  const seen = new Set();
  return items.filter((L) => {
    if (L.dot) return true;
    const key = `${L.kind} ${L.text}`;
    if ((L.path && L.kind !== "range") || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function createSearch({ root, items, shows, go, clear, more }) {
  const box = root.querySelector(".search");
  if (!box) return;
  autocomplete({ box, input: box.querySelector("input"), list: box.querySelector(".search-list"), clearBtn: box.querySelector(".search-clear"), items, shows, id: "search-opt", choose: go, cleared: clear, more });
}

// A field that lists the places and names matching what is typed in it, under it in `list`; a press outside `box`
// closes the list. choose(L): a label was chosen; cleared(): the field was emptied. id: the start of its options' ids.
// more(): a promise of other things to find, asked for the first time the field is used: { name, also, kind, icon (an
// SVG), note (shown after the name, not searched), go() (what choosing it does) }.
export function autocomplete({ box, input, list, clearBtn, items, shows, id, choose: chosen, cleared, more }) {
  const places = findable(items).map((L) => ({ name: L.text, alt: L.sub, also: L.also, kind: L.kind, L }));
  // (until they come, finding nothing says nothing)
  let found = [], active = -1, others = [], asked = false, waiting = false;
  const ask = () => {
    if (asked || !more) return;
    asked = waiting = true;
    const done = (x) => { others = x; waiting = false; if (input.value.trim() && document.activeElement === input) update(); };
    more().then(done, () => done([]));
  };

  const open = (b) => {
    list.hidden = !b;
    input.setAttribute("aria-expanded", String(b));
    box.classList.toggle("open", b);
  };
  // a name with the part that matched in gold
  function marked(text, at, len) {
    const s = document.createElement("span");
    if (at < 0) { s.textContent = text; return s; }
    const m = document.createElement("mark");
    m.textContent = text.slice(at, at + len);
    s.append(text.slice(0, at), m, text.slice(at + len));
    return s;
  }
  function render() {
    list.replaceChildren();
    if (!found.length) {
      if (input.value.trim() && !waiting) {
        const li = document.createElement("li");
        li.className = "none";
        li.textContent = "Nothing of that name on this map";
        list.append(li);
      }
      open(!!input.value.trim() && !waiting && document.activeElement === input);
      input.removeAttribute("aria-activedescendant");
      return;
    }
    found.forEach((f, i) => {
      const li = document.createElement("li"), name = document.createElement("span"), kind = document.createElement("span"), dot = document.createElement("span");
      li.id = `${id}-${i}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(i === active));
      dot.className = `mk ${f.entry.icon ? "icon" : f.entry.L.dot ? f.entry.kind : "name"}`;
      if (f.entry.icon) dot.innerHTML = f.entry.icon;
      name.className = "n";
      name.append(marked(f.entry.name, f.on === "name" ? f.at : -1, f.len));
      // the other name that matched, or else the one the map writes under the name, or else its note (an event's date)
      const other = f.on === "alt" ? f.alt : f.entry.alt ?? f.entry.note;
      if (other) {
        const alt = document.createElement("i");
        alt.append(" · ", marked(other, f.on === "alt" ? f.at : -1, f.len));
        name.append(alt);
      }
      kind.className = "k";
      kind.textContent = KIND[f.entry.kind] ?? "";
      li.append(dot, name, kind);
      // (pressing keeps the focus in the bar, so the list does not close before the choice)
      li.addEventListener("pointerdown", (e) => e.preventDefault());
      li.addEventListener("click", () => choose(i));
      li.addEventListener("pointermove", () => { if (active !== i) { active = i; mark(); } });
      list.append(li);
    });
    mark();
    open(document.activeElement === input);
  }
  function mark() {
    [...list.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === active)));
    if (active >= 0) {
      input.setAttribute("aria-activedescendant", `${id}-${active}`);
      list.children[active]?.scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  }
  function update() {
    ask();
    found = find(input.value, [...places.filter((p) => shows(p.L)), ...others]);
    active = found.length ? 0 : -1;
    if (clearBtn) clearBtn.hidden = !input.value;
    render();
  }
  function choose(i) {
    const f = found[i];
    if (!f) return;
    input.value = f.entry.name;
    if (clearBtn) clearBtn.hidden = false;
    open(false);
    input.blur();
    if (f.entry.go) f.entry.go(); else chosen(f.entry.L);
  }
  function empty() {
    input.value = "";
    found = [];
    if (clearBtn) clearBtn.hidden = true;
    open(false);
    cleared?.();
  }

  input.addEventListener("input", update);
  input.addEventListener("focus", () => { ask(); if (input.value) update(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!found.length) return;
      e.preventDefault();
      if (list.hidden) { open(true); return; }
      active = (active + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length;
      mark();
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(active >= 0 ? active : 0);
    } else if (e.key === "Escape") {
      // (kept from the menu, which Escape would otherwise close)
      e.stopPropagation();
      if (!list.hidden) open(false);
      else if (input.value) empty();
      else input.blur();
    }
  });
  clearBtn?.addEventListener("click", () => { empty(); input.focus(); });
  // a press anywhere else closes the list
  document.addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) open(false); });
  input.addEventListener("blur", () => open(false));
}
