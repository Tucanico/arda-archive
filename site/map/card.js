// ours: a place's card on the map (its markup in site/components/ArdaMap.astro), opened by a click on the place's
// marker, model or name, by choosing it in the search bar, or by a link to the map with ?place=<id> (its page's). For
// a place that is an entry it tells what /places.json has (src/places.ts: other names, kind, years, summary and
// sources) and links to the place's page; for one of the base map's places, only its name and other name. Its
// "Directions to here" opens the directions with the place as their end (route).
const SIZE = { city: "City", town: "Town" };

export function createCard({ root, closed, route }) {
  const card = root.querySelector(".place-card");
  if (!card) return { show() {}, hide() {}, isOpen: () => false };
  const $ = (s) => card.querySelector(s);
  const [name, alt, meta, summary, sources, more, none] = [".pc-name", ".pc-alt", ".pc-meta", ".pc-summary", ".pc-sources", ".pc-more", ".pc-none"].map($);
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
    for (const el of [summary, sources, more, none]) el.hidden = true;
    if (!L.id) { none.hidden = false; return; }
    load().then((all) => {
      const p = all[L.id];
      if (shown !== L) return;
      if (!p) { none.hidden = false; return; }
      fill(alt, p.names.map((n) => n.name + (n.lang || n.meaning ? ` (${[n.lang, n.meaning && `"${n.meaning}"`].filter(Boolean).join(", ")})` : "")).join(" · "));
      fill(meta, [p.kind, p.when].filter(Boolean).join(" · "));
      fill(summary, p.summary);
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
