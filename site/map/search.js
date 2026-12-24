// ours: the search bar on the map (site/components/ArdaMap.astro). It finds the places with a marker on this map as
// the map shows them (guessed places only with that switch on, and with a date set only those that stood then), by
// their names and other names, as one types (src/search.ts); choosing one sends it to go(), which flies there and rings
// its marker. Up and down move through the list, Enter chooses, Escape closes the list and then empties the bar. The
// directions' From and To fields (site/map/directions.js) find places the same way (autocomplete).
import { find } from "../../src/search.ts";

const KIND = { city: "City", town: "Town" };

export function createSearch({ root, items, shows, go, clear }) {
  const box = root.querySelector(".search");
  if (!box) return;
  autocomplete({ box, input: box.querySelector("input"), list: box.querySelector(".search-list"), clearBtn: box.querySelector(".search-clear"), items, shows, id: "search-opt", choose: go, cleared: clear });
}

// A field that lists the places matching what is typed in it, under it in `list`; a press outside `box` closes the
// list. choose(L): a place's label was chosen; cleared(): the field was emptied. id: the start of its options' ids.
export function autocomplete({ box, input, list, clearBtn, items, shows, id, choose: chosen, cleared }) {
  const places = items.filter((L) => L.dot).map((L) => ({ name: L.text, alt: L.sub, kind: L.kind, L }));
  let found = [], active = -1;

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
      if (input.value.trim()) {
        const li = document.createElement("li");
        li.className = "none";
        li.textContent = "No place of that name on this map";
        list.append(li);
      }
      open(!!input.value.trim() && document.activeElement === input);
      input.removeAttribute("aria-activedescendant");
      return;
    }
    found.forEach((f, i) => {
      const li = document.createElement("li"), name = document.createElement("span"), kind = document.createElement("span"), dot = document.createElement("span");
      li.id = `${id}-${i}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(i === active));
      dot.className = `mk ${f.entry.kind}`;
      name.className = "n";
      name.append(marked(f.entry.name, f.on === "name" ? f.at : -1, f.len));
      if (f.entry.alt) {
        const alt = document.createElement("i");
        alt.append(" · ", marked(f.entry.alt, f.on === "alt" ? f.at : -1, f.len));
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
    found = find(input.value, places.filter((p) => shows(p.L)));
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
    chosen(f.entry.L);
  }
  function empty() {
    input.value = "";
    found = [];
    if (clearBtn) clearBtn.hidden = true;
    open(false);
    cleared?.();
  }

  input.addEventListener("input", update);
  input.addEventListener("focus", () => { if (input.value) update(); });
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
