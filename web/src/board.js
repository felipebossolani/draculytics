// The dashboard: figures that share their filters. Used by the app and by the exported page.

import { h, act } from "./dom.js";
import { draw, settle } from "./charts.js";
import { pour } from "./motion.js";
import { GRAIN } from "./format.js";
import { modelOf, question, request } from "./model.js";
import { chartWord, conditionValues, cutName, plain, sentence } from "./sentence.js";

const filterId = (col, grain) => `${col}:${grain}`;

/** Columns of a twelve-column page that each chart likes to fill. */
const SPAN = { area: 8, line: 8, number: 4, bars: 5, columns: 7, heat: 8 };

/** Fills rows of the page from left to right; a chart that ends up alone keeps the emptiness beside it. */
export function compose(charts) {
  const out = [];
  for (let i = 0; i < charts.length; i++) {
    const a = SPAN[charts[i]];
    const b = SPAN[charts[i + 1]];
    if (b && a + b === 12) { out.push(a, b); i++; }
    else if (b && a < 8 && b < 8) { out.push(a >= b ? 7 : 5, a >= b ? 5 : 7); i++; }
    else out.push(a < 8 ? 7 : a === 8 && charts[i] !== "heat" ? 12 : 9);
  }
  return out;
}

export class Board {
  /**
   * `ask` sends a list of requests to the engine and resolves to their answers. Without it the page
   * only has the answers it was saved with.
   */
  constructor({ root, bar, format, profile, ask, editable = false, actions = {}, headline, figures = [] }) {
    Object.assign(this, { root, bar, format, profile, ask, editable, actions, headline });
    this.columns = profile.columns;
    this.filters = new Map();
    this.slots = new Map();
    this.figures = [];
    this.next = 1;
    this.turn = 0;
    for (const f of figures) this.figures.push(this.figure(f));
    this.watch = new ResizeObserver(() => {
      cancelAnimationFrame(this.resizing);
      this.resizing = requestAnimationFrame(() => this.redraw());
    });
    this.watch.observe(root);
    this.hear = (e) => { this.keys = e.type === "keydown"; };
    addEventListener("keydown", this.hear, true);
    addEventListener("pointerdown", this.hear, true);
  }

  close() {
    this.watch.disconnect();
    removeEventListener("keydown", this.hear, true);
    removeEventListener("pointerdown", this.hear, true);
  }

  figure(part) {
    return { id: this.next++, q: question(part.q ?? part), answer: part.answer ?? null, table: false, lens: new Map() };
  }

  async add(q, at = this.figures.length) {
    const f = this.figure({ q });
    this.figures.splice(at, 0, f);
    await this.refresh();
    return f;
  }

  remove(f) {
    this.figures = this.figures.filter((x) => x !== f);
    return this.refresh();
  }

  change(f, q) {
    f.q = q;
    return this.refresh();
  }

  // Filters -------------------------------------------------------------------------------------

  /** Filters the whole report by some buckets of a column. `add` keeps what was already chosen. */
  toggle(col, grain, picked, { add = false, width } = {}) {
    const id = filterId(col, grain);
    const old = this.filters.get(id);
    const all = new Map(add && old ? old.codes.map((c, i) => [c, old.keys[i]]) : []);
    const same = old && old.codes.length === picked.length && picked.every((p) => old.codes.includes(p.code));
    if (add) for (const p of picked) { if (all.has(p.code)) all.delete(p.code); else all.set(p.code, p.key); }
    else if (!same) for (const p of picked) all.set(p.code, p.key);
    if (all.size) this.filters.set(id, { col, grain, codes: [...all.keys()], keys: [...all.values()], width });
    else this.filters.delete(id);
  }

  clear(id) {
    if (id) this.filters.delete(id); else this.filters.clear();
    return this.refresh(true);
  }

  /** Requests that bring the engine's filters up to date, and which slots belong to whom. */
  plan() {
    const want = new Map();
    for (const [id, f] of this.filters) want.set(`all/${id}`, f);
    for (const f of this.shown()) f.q.where.forEach((w, i) => want.set(`${f.id}/${i}`, w));
    const calls = [];
    for (const [key, s] of this.slots) {
      if (!want.has(key)) {
        calls.push({ op: "filter", slot: s.slot, codes: [] });
        this.slots.delete(key);
      }
    }
    for (const [key, f] of want) {
      const says = JSON.stringify([f.col, f.grain, f.codes]);
      let s = this.slots.get(key);
      if (s?.says === says) continue;
      if (!s) {
        const used = new Set([...this.slots.values()].map((x) => x.slot));
        let slot = 0;
        while (used.has(slot)) slot++;
        if (slot > 30) throw new Error("tooManyFilters");
        s = { slot };
        this.slots.set(key, s);
      }
      s.says = says;
      calls.push({ op: "filter", slot: s.slot, col: f.col, grain: f.grain, codes: f.codes });
    }
    return calls;
  }

  /** Filters that a figure must not see: its own dimensions and the conditions of other figures. */
  skip(f) {
    let mask = 0;
    for (const [key, { slot }] of this.slots) {
      const [owner, rest] = key.split("/");
      const own = f && owner === "all" && ((f.q.by >= 0 && rest === filterId(f.q.by, f.q.grain)) || (f.q.split >= 0 && rest === filterId(f.q.split, f.q.split_grain)));
      if (own || (owner !== "all" && owner !== String(f?.id))) mask += 2 ** slot;
    }
    return mask;
  }

  shown() {
    return this.draft ? [...this.figures, this.draft] : this.figures;
  }

  // Answers -------------------------------------------------------------------------------------

  /** Asks everything again and draws it. `liquid` is for changes of filters. */
  async refresh(liquid = false) {
    const turn = ++this.turn;
    const list = this.shown();
    if (this.ask) {
      const calls = this.plan();
      const before = calls.length;
      // The last slot stays empty: asking for it only returns how many rows are left.
      calls.push({ op: "filter", slot: 31, codes: [] }, request(this.headline, this.skip(null)));
      for (const f of list) calls.push(request(f.q, this.skip(f)));
      const answers = await this.ask(calls);
      if (turn !== this.turn) return;
      this.kept = answers[before].kept;
      this.total = answers[before + 1];
      list.forEach((f, i) => { f.answer = answers[before + 2 + i]; });
    }
    this.render(liquid);
    this.onchange?.();
  }

  render(liquid) {
    const pours = [];
    this.root.replaceChildren(...this.figures.map((f, i) => this.node(f, i)));
    const spans = compose(this.figures.map((f) => f.q.chart));
    this.figures.forEach((f, i) => { f.node.dataset.span = spans[i]; });
    if (this.draft) {
      this.draftRoot.replaceChildren(this.node(this.draft, -1));
    }
    for (const f of this.shown()) pours.push(this.plot(f, liquid));
    if (liquid) pour(pours.filter(Boolean)); else pours.forEach((p) => p?.(1));
    this.sayFilters();
    this.restoreFocus();
  }

  redraw() {
    for (const f of this.shown()) {
      const room = f.plot?.clientWidth;
      if (room && Math.abs(room - f.width) > 1) this.plot(f, false)?.(1);
    }
  }

  model(f) {
    const own = (col, grain) => (col >= 0 ? new Set(this.filters.get(filterId(col, grain))?.codes) : undefined);
    return modelOf({ q: f.q, answer: f.answer, columns: this.columns, format: this.format, chosen: own(f.q.by, f.q.grain), chosenSplit: own(f.q.split, f.q.split_grain), id: f.id });
  }

  node(f, i) {
    const t = (k, v) => this.format.t(k, v);
    const change = (q) => this.change(f, q);
    let title;
    let more = [];
    if (this.editable) {
      const s = sentence({ format: this.format, columns: this.columns, q: f.q, change, values: this.actions.values });
      title = s.words;
      more = s.more;
    } else {
      title = plain(this.format, this.columns, f.q);
    }
    f.plot = h("div", { class: "plot" });
    f.read = h("p", { class: "read" });
    const foot = [i >= 0 ? h("span", { class: "folio" }, t("figure", { n: i + 1 })) : null];
    if (this.editable) foot.push(chartWord({ format: this.format, q: f.q, change }));
    if (f.q.by >= 0) foot.push(act(f.table ? t("asChart") : t("asTable"), () => { f.table = !f.table; this.focus = `${f.id}/table`; this.render(false); }, { "data-focus": `${f.id}/table` }));
    if (this.editable && i >= 0) {
      foot.push(act(t("image"), () => this.actions.image(f)));
      foot.push(act(t("remove"), () => this.remove(f), { "aria-label": `${t("remove")}: ${plain(this.format, this.columns, f.q)}` }));
    }
    f.node = h("figure", { class: `fig ${f.q.chart}`, "data-id": f.id },
      h("figcaption", {}, h("h3", {}, title), more.length ? h("p", { class: "more" }, more) : null),
      f.read, f.plot, h("p", { class: "foot" }, foot));
    return f.node;
  }

  /** Draws the chart or table of a figure. Returns what moves its marks. */
  plot(f, liquid) {
    const model = this.model(f);
    f.model = model;
    f.width = f.plot.clientWidth;
    f.read.textContent = this.resting(f, model);
    if (f.table) {
      f.plot.replaceChildren(this.tableOf(f, model));
      return null;
    }
    if (f.q.by >= 0 && !model.items.length) {
      f.plot.replaceChildren(h("p", { class: "nothing" }, this.format.t("noRows")));
      return null;
    }
    const drawing = draw(model, f.width);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${drawing.width} ${drawing.height}`);
    svg.setAttribute("width", drawing.width);
    svg.setAttribute("height", drawing.height);
    const name = plain(this.format, this.columns, f.q);
    if (f.q.by < 0) {
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", `${name}: ${model.full}`);
    } else {
      svg.setAttribute("role", "group");
      svg.setAttribute("aria-label", name);
    }
    svg.innerHTML = drawing.inner;
    this.nameMarks(f, model, drawing);
    this.dress(f, model, svg);
    const before = liquid ? f.lens : null;
    f.lens = new Map(drawing.marks.map((m) => [m.name, m.lens ?? m.len]));
    f.plot.replaceChildren(svg);
    if (this.ask && f.q.by >= 0) this.listen(f, model, svg);
    return settle(svg, drawing, before);
  }

  /** Marks keep their name between drawings, so that each one refills from its own level. */
  nameMarks(f, model, drawing) {
    drawing.marks.forEach((m, i) => {
      if (m.cell) m.name = `${model.items[i % model.items.length].code}/${model.lines[Math.floor(i / model.items.length)].code}`;
      else if (m.line) m.name = `line/${model.lines[m.series].code ?? 0}`;
      else m.name = String(model.items[i].code);
    });
  }

  /** Adds state, names and keyboard stops to what can be chosen. */
  dress(f, model, svg) {
    const wide = model.items.length;
    svg.querySelectorAll("g[data-i]").forEach((g) => {
      const i = Number(g.dataset.i);
      const item = model.items[i % wide];
      const line = f.q.chart === "heat" ? model.lines[Math.floor(i / wide)] : null;
      if (item.off || line?.off) g.classList.add("off");
      if (item.others || line?.others) g.classList.add("others");
      const on = (model.selected && !item.off) || (line && !line.off && this.filters.has(filterId(f.q.split, f.q.split_grain)));
      if (!this.ask || item.others || line?.others) return;
      g.setAttribute("role", "button");
      g.setAttribute("tabindex", "-1");
      g.setAttribute("aria-pressed", on ? "true" : "false");
      g.setAttribute("aria-label", this.reading(f, model, i));
    });
    svg.querySelector("g[tabindex]")?.setAttribute("tabindex", "0");
  }

  /** What one mark says, in full digits. */
  reading(f, model, i) {
    const t = (k, v) => this.format.t(k, v);
    const wide = model.items.length;
    const item = model.items[i % wide];
    const count = (n) => (f.q.agg === "rows" || n === null ? "" : `, ${this.format.count("rows", n)}`);
    if (f.q.chart === "heat") {
      const line = model.lines[Math.floor(i / wide)];
      return `${line.label}, ${item.label}: ${model.exact(line.values[i % wide])}${count(line.counts[i % wide])}`;
    }
    if (model.lines.length > 1) return `${item.label}: ${model.lines.map((l) => `${l.label} ${l.values[i] === null ? t("noValue") : model.exact(l.values[i])}`).join(", ")}`;
    return `${item.label}: ${item.full}${count(item.count)}`;
  }

  /** What is written above a chart when nothing is pointed at. */
  resting(f, model) {
    const notes = [];
    if (model.empty) notes.push(`${this.format.t(this.columns[f.q.by].kind === "date" ? "noDate" : "empty")}: ${model.empty.full}`);
    return notes.join(". ");
  }

  listen(f, model, svg) {
    const at = (e) => { const g = e.target.closest?.("g[data-i]"); return g ? Number(g.dataset.i) : -1; };
    const say = (i) => { f.read.textContent = i >= 0 ? this.reading(f, model, i) : this.resting(f, model); };
    const wide = model.items.length;
    const ranged = f.q.chart === "area" || f.q.chart === "line" || (f.q.chart === "columns" && f.q.grain !== GRAIN.text);
    let from = -1;
    let to = -1;
    const mark = () => svg.querySelectorAll("g[data-i]").forEach((g) => g.classList.toggle("held", from >= 0 && g.dataset.i >= Math.min(from, to) && g.dataset.i <= Math.max(from, to)));
    const choose = (i, j, add) => {
      const col = f.q.by;
      const item = model.items[i % wide];
      if (f.q.chart === "heat") {
        const line = model.lines[Math.floor(i / wide)];
        if (item.others || line.others) return;
        const both = this.filters.get(filterId(col, f.q.grain))?.codes.join() === String(item.code) && this.filters.get(filterId(f.q.split, f.q.split_grain))?.codes.join() === String(line.code);
        for (const id of [filterId(col, f.q.grain), filterId(f.q.split, f.q.split_grain)]) this.filters.delete(id);
        if (!both) {
          this.toggle(col, f.q.grain, [item], { width: f.answer.a.width });
          this.toggle(f.q.split, f.q.split_grain, [line], { width: f.answer.b.width });
        }
      } else {
        const picked = model.items.slice(Math.min(i, j), Math.max(i, j) + 1).filter((d) => !d.others);
        if (!picked.length) return;
        this.toggle(col, f.q.grain, picked, { add, width: f.answer.a.width });
      }
      this.focus = `${f.id}/${f.q.chart === "heat" ? `${item.code}-${model.lines[Math.floor(i / wide)].code}` : item.code}`;
      this.refresh(true);
    };
    svg.addEventListener("pointermove", (e) => {
      const i = at(e);
      if (from >= 0 && i >= 0) {
        to = i;
        mark();
        if (from !== to) { f.read.textContent = `${model.items[Math.min(from, to)].label} – ${model.items[Math.max(from, to)].label}`; return; }
      }
      say(i);
    });
    svg.addEventListener("pointerleave", () => { if (from < 0) say(-1); });
    svg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !ranged) return;
      from = to = at(e);
      // Touch would otherwise keep sending moves to the first mark.
      if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
    });
    let dragged = false;
    const drop = () => {
      dragged = from >= 0 && to >= 0 && from !== to;
      const [a, b] = [from, to];
      from = to = -1;
      mark();
      if (dragged) choose(a, b, false);
    };
    svg.addEventListener("pointerup", drop);
    svg.addEventListener("pointercancel", () => { from = to = -1; mark(); });
    svg.addEventListener("click", (e) => {
      const i = at(e);
      if (dragged) { dragged = false; return; }
      if (i >= 0) choose(i, i, e.shiftKey || e.ctrlKey || e.metaKey);
    });
    svg.addEventListener("focusin", (e) => say(at(e)));
    svg.addEventListener("focusout", () => say(-1));
    svg.addEventListener("keydown", (e) => {
      const i = at(e);
      if (i < 0) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(i, i, e.shiftKey || e.ctrlKey || e.metaKey); return; }
      const heat = f.q.chart === "heat";
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: heat ? wide : 1, ArrowUp: heat ? -wide : -1 }[e.key];
      const goal = e.key === "Home" ? 0 : e.key === "End" ? (heat ? wide * model.lines.length : wide) - 1 : step ? i + step : -1;
      const next = svg.querySelector(`g[data-i="${goal}"][tabindex]`);
      if (!next) return;
      e.preventDefault();
      svg.querySelector('g[tabindex="0"]')?.setAttribute("tabindex", "-1");
      next.setAttribute("tabindex", "0");
      next.focus();
    });
  }

  /** After a redraw the keyboard is where it was. */
  restoreFocus() {
    if (!this.focus) return;
    // Someone using a mouse does not need a frame around what was just clicked.
    if (!this.keys) { this.focus = null; return; }
    const [id, rest] = this.focus.split("/");
    this.focus = null;
    const f = this.shown().find((x) => String(x.id) === id);
    if (!f) return;
    let node = f.node.querySelector(`[data-focus="${id}/${rest}"]`);
    if (!node && f.model) {
      const [code, line] = rest.split("-");
      const i = f.model.items.findIndex((d) => String(d.code) === code) + (line !== undefined ? f.model.lines.findIndex((l) => String(l.code) === line) * f.model.items.length : 0);
      node = f.plot.querySelector(`g[data-i="${i}"]`);
    }
    node?.focus({ preventScroll: true });
  }

  tableOf(f, model) {
    const t = (k) => this.format.t(k);
    const first = cutName(this.format, this.columns, f.q.by, f.q.grain);
    const value = plain(this.format, this.columns, { ...f.q, by: -1, split: -1, where: [] });
    const split = f.q.split >= 0;
    const items = model.empty ? [model.empty, ...model.items] : model.items;
    const head = split ? [first, ...model.lines.map((l) => l.label)] : [first, value, ...(f.q.agg === "rows" ? [] : [t("rowsHead")])];
    const wide = f.answer.b ? model.lines.length : 1;
    const body = items.map((d) => h("tr", {}, h("th", { scope: "row" }, d.label),
      split ? model.lines.map((_, s) => h("td", {}, model.exact(f.answer.values[d.i * wide + s]))) : [h("td", {}, d.full), f.q.agg === "rows" ? null : h("td", {}, d.count === null ? t("noValue") : this.format.number(d.count))]));
    return h("div", { class: "scroll", tabindex: "0", role: "region", "aria-label": plain(this.format, this.columns, f.q) },
      h("table", {}, h("thead", {}, h("tr", {}, head.map((x) => h("th", { scope: "col" }, x)))), h("tbody", {}, body)));
  }

  /** The line that says what the whole report is limited to. */
  sayFilters() {
    const t = (k, v) => this.format.t(k, v);
    const parts = [...this.filters].map(([id, f]) => h("span", { class: "only" },
      `${cutName(this.format, this.columns, f.col, f.grain)} ${t("is")} `, h("b", {}, this.rangeText(f) ?? conditionValues(this.format, this.columns, f)), " ",
      this.ask && act(t("lift"), () => this.clear(id), { "aria-label": `${t("lift")}: ${this.columns[f.col].name}` })));
    this.bar.replaceChildren(h("p", {}, parts.length ? [h("span", { class: "lead" }, t("only")), parts,
      h("span", { class: "kept" }, t("keptRows", { n: this.format.number(this.kept), all: this.format.number(this.profile.rows) })),
      this.ask && parts.length > 1 ? act(t("clearAll"), () => this.clear()) : null] : h("span", { class: "lead" }, t("everything", { rows: this.format.count("rows", this.profile.rows) }))));
  }

  /** "March 2019 – June 2019" when the chosen values follow each other. */
  rangeText(f) {
    if (f.codes.length < 3 || f.grain === GRAIN.text || f.keys.includes(null)) return null;
    const codes = [...f.codes].sort((a, b) => a - b);
    if (codes.at(-1) - codes[0] !== codes.length - 1) return null;
    const key = (code) => this.format.key(f.keys[f.codes.indexOf(code)], f.grain, this.columns[f.col].unit, { width: f.width });
    return `${key(codes[0])} – ${key(codes.at(-1))}`;
  }

  /** Columns that the report needs, for the exported page. */
  used() {
    const cols = new Set([this.headline, ...this.figures.map((f) => f.q)].flatMap((q) => [q.agg === "rows" ? -1 : q.col, q.by, q.split, ...q.where.map((w) => w.col)]));
    for (const f of this.filters.values()) cols.add(f.col);
    cols.delete(-1);
    return [...cols].sort((a, b) => a - b);
  }
}
