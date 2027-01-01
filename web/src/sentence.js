// A question is a sentence. Every underlined word is a choice.

import { h, openMenu, closeMenu, choices } from "./dom.js";
import { GRAIN } from "./format.js";
import { AGGS, aggsFor, chartsFor, grainKey, grainsFor, question, usualGrain } from "./model.js";

/** "month of visited_at", or only the name when there is one way to cut it. */
export function cutName(format, columns, col, grain) {
  const name = columns[col].name;
  return grain === GRAIN.text || grain === GRAIN.value ? name : format.t("grainOf", { grain: format.t(grainKey(grain)), name });
}

export function conditionValues(format, columns, w) {
  const names = w.keys.map((k) => format.key(k, w.grain, columns[w.col].unit, { width: w.width }));
  return names.length > 3 ? format.t("andMore", { names: names.slice(0, 2).join(", "), n: format.number(names.length - 2) }) : format.list(names);
}

/** The sentence as plain text. */
export function plain(format, columns, q) {
  const t = (k) => format.t(k);
  const parts = [t(`agg.${q.agg}`)];
  if (q.agg !== "rows") parts.push(columns[q.col].name);
  if (q.by >= 0) parts.push(t("by"), cutName(format, columns, q.by, q.grain));
  if (q.split >= 0) parts.push(t("andBy"), cutName(format, columns, q.split, q.split_grain));
  q.where.forEach((w, i) => parts.push(t(i ? "and" : "where"), columns[w.col].name, t("is"), conditionValues(format, columns, w)));
  return parts.join(" ");
}

/**
 * The sentence with its choices. `change` gets the new question, `values` finds the values of a column.
 */
export function sentence({ format, columns, q, change, values }) {
  const t = (k, v) => format.t(k, v);
  const set = (part) => { closeMenu(); change(question({ ...q, ...part })); };
  const word = (text, title, build, soft) => {
    const b = h("button", { type: "button", class: soft ? "word soft" : "word", "aria-haspopup": "dialog", "aria-expanded": "false", "data-word": title }, text);
    b.addEventListener("click", () => openMenu(b, title, build));
    return b;
  };
  const columnList = (fits, pick, on) => choices(columns.map((c, i) => ({ c, i })).filter(({ c }) => fits(c)).map(({ c, i }) => ({ text: c.name, note: t(`kind.${c.kind}`), on: i === on, pick: () => pick(i, c) })));

  const out = [];
  out.push(word(t(`agg.${q.agg}`), t("choose.agg"), (p) => {
    p.append(choices(AGGS.filter((a) => a === "rows" || columns.some((c) => aggsFor(c).includes(a))).map((a) => ({
      text: t(`aggName.${a}`), on: a === q.agg,
      pick: () => set({ agg: a, col: aggsFor(columns[q.col]).includes(a) ? q.col : columns.findIndex((c) => aggsFor(c).includes(a)) }),
    }))));
  }));
  if (q.agg !== "rows") {
    out.push(" ", word(columns[q.col].name, t("choose.col"), (p) => {
      p.append(columnList((c) => aggsFor(c).includes(q.agg), (i) => set({ col: i }), q.col));
    }));
  }

  const cut = (key, grainOf, title, none) => word(q[key] < 0 ? none : cutName(format, columns, q[key], q[grainOf]), title, (p) => {
    const list = [];
    columns.forEach((c, i) => {
      const grains = grainsFor(c);
      if (grains.length === 1) { list.push({ text: cutName(format, columns, i, grains[0]), on: q[key] === i, pick: () => set({ [key]: i, [grainOf]: grains[0] }) }); return; }
      list.push({ heading: c.name });
      for (const g of grains) list.push({ text: t(grainKey(g)), on: q[key] === i && q[grainOf] === g, pick: () => set({ [key]: i, [grainOf]: g }) });
    });
    if (q[key] >= 0) list.unshift({ text: key === "by" ? t("allTogether") : t("noSplit"), pick: () => set(key === "by" ? { by: -1, split: -1 } : { split: -1 }) });
    p.append(choices(list));
  }, q[key] < 0);

  if (q.by >= 0) out.push(` ${t("by")} `);
  else out.push(", ");
  out.push(cut("by", "grain", t("choose.by"), t("allTogether")));
  if (q.by >= 0) {
    if (q.split >= 0) out.push(` ${t("andBy")} `, cut("split", "split_grain", t("choose.split"), ""));
  }

  const edit = (w, i) => {
    const chooseValues = (p, leave, col, grain) => {
      const chosen = new Map(w && w.col === col && w.grain === grain ? w.codes.map((c, k) => [c, w.keys[k]]) : []);
      const list = h("div", { class: "values" });
      let width;
      const done = h("button", { type: "button", class: "act done", onClick: () => {
        const where = [...q.where];
        const made = { col, grain, codes: [...chosen.keys()], keys: [...chosen.values()], width };
        if (!chosen.size) { if (i !== undefined) where.splice(i, 1); } else if (i === undefined) where.push(made); else where[i] = made;
        set({ where });
      } }, t("done"));
      const show = async (text) => {
        const found = await values(col, grain, text);
        width = found.width;
        list.replaceChildren(h("ul", { class: "choices" }, found.values.map((v) => {
          const box = h("input", { type: "checkbox", checked: chosen.has(v.code) });
          box.addEventListener("change", () => { if (box.checked) chosen.set(v.code, v.key); else chosen.delete(v.code); });
          return h("li", {}, h("label", {}, box, h("span", {}, format.key(v.key, grain, columns[col].unit, { width })), h("small", {}, format.number(v.rows))));
        })), found.values.length ? "" : h("p", { class: "soft" }, t("nothingFound")), found.found > found.values.length ? h("p", { class: "soft" }, format.count("moreValues", found.found - found.values.length)) : "");
      };
      const search = columns[col].kind === "text" ? h("input", { type: "search", placeholder: t("search"), "aria-label": t("search"), onInput: (e) => show(e.target.value) }) : null;
      p.replaceChildren(...[search, list, done].filter(Boolean));
      show("");
      (search ?? done).focus({ preventScroll: true });
    };
    return (p, leave) => {
      if (w) { chooseValues(p, leave, w.col, w.grain); return; }
      p.append(columnList((c) => c.kind !== "text" || c.distinct > 1, (col, c) => chooseValues(p, leave, col, c.kind === "date" ? (c.grain <= GRAIN.month ? GRAIN.year : c.grain) : usualGrain(c)), -1));
    };
  };
  q.where.forEach((w, i) => {
    out.push(` ${t(i ? "and" : "where")} ${cutName(format, columns, w.col, w.grain)} ${t("is")} `, word(conditionValues(format, columns, w), t("choose.values"), edit(w, i)));
  });
  const more = [];
  if (q.by >= 0 && q.split < 0) more.push(word(t("addSplit"), t("choose.split"), (p) => {
    const list = [];
    columns.forEach((c, i) => {
      const grains = grainsFor(c).filter((g) => i !== q.by || g !== q.grain);
      if (i === q.by && c.kind !== "date") return;
      if (grains.length > 1) list.push({ heading: c.name });
      for (const g of grains) list.push({ text: grains.length > 1 ? t(grainKey(g)) : cutName(format, columns, i, g), pick: () => set({ split: i, split_grain: g }) });
    });
    p.append(choices(list));
  }, true));
  if (q.where.length < 4) more.push(word(t("addWhere"), t("choose.where"), edit(), true));
  return { words: out, more };
}

/** The choice of how to draw an answer. */
export function chartWord({ format, q, change }) {
  const allowed = chartsFor(q);
  if (allowed.length < 2) return null;
  const b = h("button", { type: "button", class: "act", "aria-haspopup": "dialog", "aria-expanded": "false" }, format.t(`chart.${q.chart}`));
  b.addEventListener("click", () => openMenu(b, format.t("choose.chart"), (p) => {
    p.append(choices(allowed.map((c) => ({ text: format.t(`chart.${c}`), on: c === q.chart, pick: () => { closeMenu(); change(question({ ...q, chart: c })); } }))));
  }));
  return b;
}
