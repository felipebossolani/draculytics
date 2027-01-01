// From a question and the engine's answer to what a chart needs to know.

import { GRAIN, GRAIN_NAMES } from "./format.js";

export const AGGS = ["rows", "sum", "avg", "median", "min", "max", "distinct"];
export const ADDS = new Set(["rows", "sum", "distinct"]);

const inTime = (grain) => grain >= GRAIN.year && grain <= GRAIN.day;
const inOrder = (grain) => grain !== GRAIN.text;

/** Which aggregations make sense for a column. */
export function aggsFor(column) {
  if (column.kind === "number") return AGGS;
  if (column.kind === "date") return ["rows", "min", "max", "distinct"];
  return ["rows", "distinct"];
}

/** Ways to cut a column into groups, the usual one first. */
export function grainsFor(column) {
  if (column.kind === "text") return [GRAIN.text];
  if (column.kind === "number") return column.few ? [GRAIN.value, GRAIN.bin] : [GRAIN.bin];
  const cyclic = [GRAIN.monthOfYear, GRAIN.weekday, ...(column.timed ? [GRAIN.hour] : [])];
  return [GRAIN.year, GRAIN.quarter, GRAIN.month, GRAIN.week, GRAIN.day, ...cyclic];
}

export const usualGrain = (column) => (column.kind === "date" ? column.grain ?? GRAIN.month : grainsFor(column)[0]);

/** Charts that can answer a question, the best one first. */
export function chartsFor(q) {
  if (q.by < 0) return ["number"];
  if (q.split >= 0) return inOrder(q.grain) ? ["heat", "line"] : ["heat"];
  if (inTime(q.grain)) return ADDS.has(q.agg) ? ["area", "line", "columns", "bars"] : ["line", "columns", "bars"];
  if (q.grain === GRAIN.text) return ["bars", "columns"];
  return ADDS.has(q.agg) ? ["columns", "area", "bars"] : ["columns", "line", "bars"];
}

/** A complete question from a partial one, with a chart that can draw it. */
export function question(part) {
  const q = { agg: "rows", col: 0, by: -1, grain: 0, split: -1, split_grain: 0, where: [], chart: "", ...part };
  const allowed = chartsFor(q);
  if (!allowed.includes(q.chart)) q.chart = q.chart === "line" && allowed.includes("area") ? "area" : allowed[0];
  return q;
}

/** The same question with something changed. A chart nobody chose by hand gives way to the best one for the new question. */
export function changed(q, part) {
  const next = { ...q, ...part };
  return question("chart" in part || q.chart !== chartsFor(q)[0] ? next : { ...next, chart: "" });
}

export function request(q, skip, extra = {}) {
  const limits = { bars: [15, 1], columns: [40, 1], heat: [q.grain === GRAIN.text ? 16 : 400, 12], line: [400, 4], area: [400, 1], number: [1, 1] }[q.chart];
  return {
    op: "ask", agg: q.agg, col: q.col, by: q.by, grain: q.grain, split: q.split, split_grain: q.split_grain,
    limit: limits[0], split_limit: limits[1], skip, ...extra,
  };
}

/** The unit of an answer: counting things has none. */
const unitOf = (q, columns) => (q.agg === "rows" || q.agg === "distinct" ? 0 : columns[q.col].unit);

function lane(format, columns, col, grain, part) {
  const unit = columns[col].unit;
  const items = part.keys.map((key, i) => ({
    key, code: part.codes[i],
    label: format.key(key, grain, unit, { width: part.width }),
    axis: format.key(key, grain, unit, { short: true, width: part.width }),
  }));
  if (part.merged) items.push({ key: undefined, code: -1, label: format.count("others", part.merged), axis: format.t("othersShort"), others: true });
  return items;
}

/** Labels for the time axis: years when there are many, whatever fits otherwise. */
function ticksFor(items, grain, format) {
  const all = items.map((d, i) => ({ i, text: d.axis }));
  const keyed = items.filter((d) => typeof d.key === "number");
  if (!keyed.length) return all;
  const year = (k) => (grain === GRAIN.month ? Math.floor(k / 12) : grain === GRAIN.quarter ? Math.floor(k / 4) : new Date((grain === GRAIN.week ? k * 7 - 3 : k) * 86400000).getUTCFullYear());
  if ([GRAIN.month, GRAIN.quarter, GRAIN.week, GRAIN.day].includes(grain)) {
    const years = [];
    items.forEach((d, i) => { if (typeof d.key === "number" && (!years.length || year(d.key) !== years.at(-1).year)) years.push({ i, year: year(d.key), text: String(year(d.key)) }); });
    if (years.length > 2) return years.filter((t, k) => k > 0 || years[1].i - t.i > items.length / 30);
    // The year once, and then only the months.
    if (grain === GRAIN.month) return all.map(({ i, text }) => ({ i, text: typeof items[i].key === "number" && !years.some((y) => y.i === i) ? format.key((((items[i].key % 12) + 12) % 12) + 1, GRAIN.monthOfYear, 0, { short: true }) : text }));
    if (grain === GRAIN.day && items.length > 45) return all.filter((t) => typeof items[t.i].key === "number" && new Date(items[t.i].key * 86400000).getUTCDate() === 1);
  }
  return all;
}

/**
 * What a chart draws. `chosen` is the set of selected bucket codes of its own dimension,
 * and `chosenSplit` the same for the second one.
 */
export function modelOf({ q, answer, columns, format, chosen, chosenSplit, id = 0 }) {
  const unit = unitOf(q, columns);
  const column = columns[q.col];
  const say = (v) => format.value(v, unit, { short: true });
  const exact = (v) => format.value(v, unit);
  const model = { chart: q.chart, id, fromZero: ADDS.has(q.agg), say, unit };
  if (q.by < 0) {
    const v = answer.values[0];
    const text = format.value(v, unit);
    return { ...model, total: text.length > 15 ? format.value(v, unit, { short: true }) : text, full: text, value: v, items: [], lines: [] };
  }
  const items = lane(format, columns, q.by, q.grain, answer.a).map((d, i) => ({ ...d, i }));
  const wide = answer.b ? answer.b.keys.length + (answer.b.merged ? 1 : 0) : 1;
  items.forEach((d, i) => {
    d.value = answer.values[i * wide];
    d.count = answer.counts[i * wide];
    d.short = d.value === null ? format.t("noValue") : say(d.value);
    d.full = exact(d.value);
    d.off = Boolean(chosen?.size && !chosen.has(d.code));
    d.quiet = d.others || d.key === null;
  });
  // Rows with no date have no place on a time line; they are told apart in words.
  const empty = q.grain !== GRAIN.text && items[0]?.key === null ? items[0] : null;
  let kept = empty ? items.slice(1) : items;
  // Groups left without rows by a filter keep their place in order, but not in a ranking.
  let lines;
  if (answer.b) {
    const names = lane(format, columns, q.split, q.split_grain, answer.b);
    lines = names.map((name, s) => ({
      ...name, off: Boolean(chosenSplit?.size && !chosenSplit.has(name.code)),
      values: kept.map((d) => answer.values[d.i * wide + s]),
      counts: kept.map((d) => answer.counts[d.i * wide + s]),
    }));
  } else {
    lines = [{ label: "", values: kept.map((d) => d.value), counts: kept.map((d) => d.count) }];
  }
  if (q.chart === "bars" && q.grain === GRAIN.text && !chosen?.size) {
    const rank = (d) => (d.others ? -Infinity : d.value === null ? -1e300 : Number(d.value));
    kept = [...kept].sort((a, b) => rank(b) - rank(a) || a.i - b.i);
  }
  return {
    ...model, items: kept, lines, empty, exact,
    selected: chosen?.size ? chosen : null,
    ticks: ticksFor(kept, q.grain, format),
    isDate: column.kind === "date",
  };
}

/** Names of grains for the texts of the page. */
export const grainKey = (grain) => `grain.${GRAIN_NAMES[grain]}`;
