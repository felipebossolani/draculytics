// A few lines instead of a framework.

/** Creates an element. Functions become listeners, `true` an empty attribute. */
export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

const button = (cls, text, onClick, attrs = {}) => h("button", { type: "button", class: cls, onClick, ...attrs }, text);

/** A word that does something. */
export const act = (text, onClick, attrs) => button("act", text, onClick, attrs);

let open = null;

export function closeMenu() {
  if (!open) return;
  const { panel, anchor, away } = open;
  open = null;
  document.removeEventListener("pointerdown", away, true);
  panel.remove();
  anchor.setAttribute("aria-expanded", "false");
}

/** Opens a sheet of paper next to a word. `build` fills it and may return the element to focus. */
export function openMenu(anchor, title, build) {
  const same = open?.anchor === anchor;
  closeMenu();
  if (same) return;
  const panel = h("div", { class: "menu", role: "dialog", "aria-label": title });
  const away = (e) => { if (!panel.contains(e.target) && !anchor.contains(e.target)) closeMenu(); };
  const leave = () => { closeMenu(); if (anchor.isConnected) anchor.focus(); };
  panel.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.stopPropagation(); leave(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const stops = [...panel.querySelectorAll("input, button:not([disabled])")];
    const at = stops.indexOf(document.activeElement);
    stops[(at + (e.key === "ArrowDown" ? 1 : -1) + stops.length) % stops.length]?.focus();
    e.preventDefault();
  });
  panel.addEventListener("focusout", (e) => { if (e.relatedTarget && !panel.contains(e.relatedTarget) && e.relatedTarget !== anchor) closeMenu(); });
  // Beside its word in the document, so that the keyboard finds it next.
  anchor.after(panel);
  open = { panel, anchor, away };
  const first = build(panel, leave);
  anchor.setAttribute("aria-expanded", "true");
  place(panel, anchor);
  document.addEventListener("pointerdown", away, true);
  (first ?? panel.querySelector("[aria-current=true]") ?? panel.querySelector("button, input"))?.focus({ preventScroll: true });
}

function place(panel, anchor) {
  if (innerWidth < 700) {
    // On a phone the sheet covers the lower part, so the word moves above it.
    const a = anchor.getBoundingClientRect();
    const line = innerHeight - panel.offsetHeight - 24;
    if (a.bottom > line) scrollBy(0, a.bottom - line);
    return;
  }
  const parent = panel.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const a = anchor.getBoundingClientRect();
  const left = Math.max(16, Math.min(a.left, document.querySelector("footer").getBoundingClientRect().right - panel.offsetWidth));
  panel.style.left = `${left - parent.left}px`;
  const room = innerHeight - a.bottom - 24;
  const above = room < 220 && a.top > room;
  panel.style.maxHeight = `${Math.max(180, Math.min(460, above ? a.top - 24 : room))}px`;
  panel.style.top = above ? `${a.top - parent.top - panel.offsetHeight - 8}px` : `${a.bottom - parent.top + 6}px`;
}

/** A list of choices. Each is `{ text, note, on, pick, heading }`. */
export function choices(items) {
  return h("ul", { class: "choices" }, items.map((c) => (c.heading
    ? h("li", { class: "heading" }, c.heading)
    : h("li", {}, button("", [h("span", {}, c.text), c.note ? h("small", {}, c.note) : null], c.pick, { "aria-current": c.on ? "true" : undefined })))));
}
