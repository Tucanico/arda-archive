// ours: a place's card on the map (its markup in site/components/ArdaMap.astro), opened by a click on the place's
// marker, model or name, by choosing it in the search bar, or by a link to the map with ?place=<id> (its page's). For
// a place that is an entry it tells what /places.json has (src/places.ts: other names, kind, years, summary, events,
// each with its mark and a link to its page, the people who came there, each linked to their page, and sources) and
// links to the place's page; for one of the base map's places, only its name and other name. Its
// "Directions to here" opens the directions with the place as their end (route).
const SIZE = { city: "City", town: "Town" };
// an event's mark, as the map draws it at its places on its day (lotrproject.js) and lists it under the date control: a
// battle's crossed swords in a red disc, any other event's star in a dark one (an SVG's insides, viewBox -9 -9 18 18)
export const MARK = {
  battle: '<circle r="8" fill="#8e3324"/><path d="M-4.4 4.4L4 -4M4.4 4.4L-4 -4" stroke="#f3e9d2" stroke-width="1.6" stroke-linecap="round"/><path d="M-4 1.2L-1.2 4M4 1.2L1.2 4" stroke="#f3e9d2" stroke-width="1.4" stroke-linecap="round"/>',
  other: '<circle r="8" fill="#2a1f15"/><path d="M0 -5.4L1.3 -1.3L5.4 0L1.3 1.3L0 5.4L-1.3 1.3L-5.4 0L-1.3 -1.3Z" fill="#d6a94e"/>',
};

export function createCard({ root, closed, route }) {
  const card = root.querySelector(".place-card");
  if (!card) return { show() {}, hide() {}, isOpen: () => false };
  const $ = (s) => card.querySelector(s);
  const [name, alt, meta, summary, events, people, sources, more, none] = [".pc-name", ".pc-alt", ".pc-meta", ".pc-summary", ".pc-events", ".pc-people", ".pc-sources", ".pc-more", ".pc-none"].map($);
  let infos = null, shown = null;
  // the entries' cards, fetched once, when the first card opens (none, where the fetch fails)
  const load = () => (infos ??= fetch("/places.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

  const fill = (el, text) => { el.textContent = text ?? ""; el.hidden = !text; };
  function show(L) {
    shown = L;
    card.hidden = false;
    card.scrollTop = 0;
    fill(name, L.text);
    fill(alt, L.sub);
    fill(meta, SIZE[L.kind]);
    for (const el of [summary, events, people, sources, more, none]) el.hidden = true;
    if (!L.id) { none.hidden = false; return; }
    load().then((all) => {
      const p = all[L.id];
      if (shown !== L) return;
      if (!p) { none.hidden = false; return; }
      fill(alt, p.names.map((n) => n.name + (n.lang || n.meaning ? ` (${[n.lang, n.meaning && `"${n.meaning}"`].filter(Boolean).join(", ")})` : "")).join(" · "));
      fill(meta, [p.kind, p.when].filter(Boolean).join(" · "));
      fill(summary, p.summary);
      events.replaceChildren(...p.events.map((e) => {
        const li = document.createElement("li"), a = document.createElement("a"), when = document.createElement("span");
        li.innerHTML = `<svg viewBox="-9 -9 18 18" aria-hidden="true">${MARK[e.kind === "battle" ? "battle" : "other"]}</svg>`;
        a.href = `/events/${e.id}`; a.textContent = e.name;
        when.className = "pc-when"; when.textContent = e.when;
        li.append(a, " ", when);
        return li;
      }));
      events.hidden = !p.events.length;
      const who = document.createElement("span");
      who.className = "pc-label"; who.textContent = "People";
      people.replaceChildren(who, " ", ...p.people.flatMap((x, i) => {
        const a = document.createElement("a");
        a.href = `/people/${x.id}`; a.textContent = x.name;
        return i ? [", ", a] : [a];
      }));
      people.hidden = !p.people.length;
      sources.replaceChildren(...p.sources.map((s) => {
        const li = document.createElement("li"), t = document.createElement("cite");
        t.textContent = s.title;
        li.append(t, `, ${s.ref}`);
        return li;
      }));
      sources.hidden = !p.sources.length;
      more.href = `/places/${p.id}`;
      more.textContent = `More about ${p.name}`;
      more.hidden = false;
    });
  }
  // keep: closed for something else that takes the place on (the directions), so closed() isn't told
  function hide(keep = false) {
    if (card.hidden) return;
    card.hidden = true;
    shown = null;
    if (!keep) closed?.();
  }
  $(".pc-close")?.addEventListener("click", () => hide());
  $(".pc-route")?.addEventListener("click", () => { if (shown) route?.(shown); });
  // Escape closes it, unless typing in a field or a pop-up is open, which close first; and then only it, not the menu's
  // page as well (caught before the page's own handler in ArdaMap.astro)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || card.hidden) return;
    const t = e.target;
    if (t instanceof HTMLElement && t.closest("input")) return;
    if (root.querySelector(".options-pop:not([hidden]), .date-pop:not([hidden])")) return;
    hide();
    e.stopPropagation();
  }, { capture: true });
  return { show, hide, isOpen: () => !card.hidden };
}
