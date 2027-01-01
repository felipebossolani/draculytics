// The charts. Each one is drawn from a model into SVG text plus a list of marks that can move.
// Colors are CSS variables, so the same drawing serves the page, paper and the poster.

import { level, lean } from "./motion.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const r = (n) => Math.round(n * 100) / 100;

let ruler;
/** Width of a text in the data typeface. */
export function textWidth(text, size, weight = 400, family = "Franklin") {
  ruler ??= document.createElement("canvas").getContext("2d");
  ruler.font = `${weight} ${size}px ${family}, sans-serif`;
  return ruler.measureText(text).width;
}

export function clip(text, size, room, weight) {
  if (textWidth(text, size, weight) <= room) return text;
  let a = 0;
  let b = text.length;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    if (textWidth(`${text.slice(0, m).trimEnd()}…`, size, weight) <= room) a = m; else b = m - 1;
  }
  return `${text.slice(0, a).trimEnd()}…`;
}

const label = (x, y, text, { anchor = "start", size = 13, cls = "", weight = 400 } = {}) =>
  `<text x="${r(x)}" y="${r(y)}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}"${cls ? ` class="${cls}"` : ""}>${esc(text)}</text>`;

const DEFS = `<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" class="p0"/><rect width="3" height="6" class="p1"/></pattern></defs>`;

const number = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));

/** Smallest and largest value, always with zero for marks whose length is the value. */
function extent(values, zero) {
  let lo = zero ? 0 : Infinity;
  let hi = zero ? 0 : -Infinity;
  for (const v of values) {
    if (v === null) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (lo > hi) return [0, 1];
  if (lo === hi) return lo === 0 ? [0, 1] : lo > 0 ? [0, hi] : [lo, 0];
  return [lo, hi];
}

/** Path of a column or bar whose free end is a liquid surface leaning by `tilt`. */
function barPath(m, len, tilt) {
  const t = Math.min(Math.abs(len), 7) * tilt;
  if (m.flat) {
    const x = m.x0 + len;
    return `M${r(m.x0)} ${r(m.y)}H${r(x + t)}Q${r(x)} ${r(m.y + m.h / 2)} ${r(x - t)} ${r(m.y + m.h)}H${r(m.x0)}Z`;
  }
  const y = m.y0 - len;
  return `M${r(m.x)} ${r(m.y0)}V${r(y + t)}Q${r(m.x + m.w / 2)} ${r(y)} ${r(m.x + m.w)} ${r(y - t)}V${r(m.y0)}Z`;
}

/** Ranked list: names on the left, thick bars, values at their ends. */
function bars(model, w) {
  const row = w < 420 ? 32 : 36;
  const thick = row - 10;
  const size = 14;
  const values = model.items.map((d) => number(d.value));
  const [lo, hi] = extent(values, true);
  const nameRoom = Math.min(Math.max(...model.items.map((d) => textWidth(d.label, size)), 20), w * 0.36);
  const ends = model.items.map((d) => textWidth(d.short, size, 600) + 10);
  const left = nameRoom + 14;
  const negative = lo < 0 ? Math.max(...ends.filter((_, i) => values[i] < 0)) : 0;
  const room = w - left - negative - Math.max(...ends);
  const k = room / (hi - lo || 1);
  const x0 = left + negative - lo * k;
  let svg = "";
  const marks = model.items.map((d, i) => {
    const y = i * row + 5;
    const v = values[i] ?? 0;
    const len = v * k;
    const end = len < 0 ? x0 + len - 8 : x0 + len + 8;
    svg += `<g data-i="${i}"><rect class="hit" x="0" y="${y - 5}" width="${w}" height="${row}"/>${label(0, y + thick / 2 + 5, clip(d.label, size, nameRoom), { size, cls: d.quiet ? "soft" : "" })}<path class="mark"/>${label(end, y + thick / 2 + 5, d.short, { size, weight: 600, anchor: len < 0 ? "end" : "start", cls: "val" })}</g>`;
    return { flat: true, x0, y, h: thick, len: v && Math.abs(len) < 1.5 ? Math.sign(v) * 1.5 : len };
  });
  svg += `<line class="base" x1="${r(x0)}" x2="${r(x0)}" y1="0" y2="${model.items.length * row}"/>`;
  return { svg, height: model.items.length * row, marks, path: barPath };
}

/** How many labels to jump so that none touch. */
function stride(labels, step, size) {
  const widest = Math.max(...labels.map((l) => textWidth(l, size)));
  return Math.max(1, Math.ceil((widest + 10) / step));
}

/** Upright columns, close together. */
function columns(model, w, tall) {
  const n = model.items.length;
  const size = 13;
  const top = 26;
  const foot = 28;
  const h = tall ?? Math.max(210, Math.min(330, w * 0.46));
  const values = model.items.map((d) => number(d.value));
  const [lo, hi] = extent(values, true);
  const gap = n > 60 ? 1 : n > 24 ? 3 : Math.min(12, (w / n) * 0.16);
  const step = (w + gap) / n;
  const bw = Math.min(step - gap, 120);
  const plot = h - top - foot - (lo < 0 ? 18 : 0);
  const k = plot / (hi - lo || 1);
  const y0 = top + hi * k;
  const fits = values.every((_, i) => textWidth(model.items[i].short, size, 600) < step - 4);
  const best = values.indexOf(Math.max(...values.map((v) => v ?? -Infinity)));
  const jump = stride(model.items.map((d) => d.axis), step, size);
  let svg = "";
  const marks = model.items.map((d, i) => {
    const x = i * step + (step - gap - bw) / 2;
    const v = values[i] ?? 0;
    const len = v * k;
    const shown = fits || i === best;
    const at = Math.min(Math.max(x + bw / 2, textWidth(d.short, size, 600) / 2), w - textWidth(d.short, size, 600) / 2);
    svg += `<g data-i="${i}"><rect class="hit" x="${r(i * step - gap / 2)}" y="0" width="${r(step)}" height="${h}"/><path class="mark"/>${shown && values[i] !== null ? label(at, len < 0 ? y0 - len + 16 : y0 - len - 8, d.short, { size, weight: 600, anchor: "middle", cls: "val" }) : ""}${i % jump === 0 ? label(x + bw / 2, h - 6, clip(d.axis, size, step * jump), { size, anchor: "middle", cls: "soft" }) : ""}</g>`;
    return { x, w: bw, y0, len: v && Math.abs(len) < 1.5 ? Math.sign(v) * 1.5 : len };
  });
  svg += `<line class="base" x1="0" x2="${r(w)}" y1="${r(y0)}" y2="${r(y0)}"/>`;
  return { svg, height: h, marks, path: barPath };
}

/** Line through points, broken where there is no value. */
function track(points, lens, y0, wave) {
  let d = "";
  let open = false;
  points.forEach((p, i) => {
    if (lens[i] === null) { open = false; return; }
    d += `${open ? "L" : "M"}${r(p)} ${r(y0 - lens[i] + wave(p))}`;
    open = true;
  });
  return d;
}

/** Time as an area when values add up, as a line when they do not. Several series are always lines. */
function series(model, w, tall) {
  const filled = model.chart === "area" && model.lines.length === 1;
  const size = 13;
  const top = 30;
  const foot = 30;
  const h = tall ?? Math.max(230, Math.min(380, w * 0.42));
  const all = model.lines.flatMap((l) => l.values.map(number));
  const [lo, hi] = extent(all, filled || model.fromZero);
  const names = model.lines.length > 1 ? Math.min(Math.max(...model.lines.map((l) => textWidth(l.label, 14, 600))) + 14, w * 0.3) : 0;
  const pad = filled ? 0 : 6;
  const room = w - names - pad * 2;
  const n = model.items.length;
  const step = n > 1 ? room / (n - 1) : 0;
  const xs = model.items.map((_, i) => (n > 1 ? pad + i * step : w / 2));
  // Room for the lowest value, which is written under its point and above the axis.
  const under = !filled && model.lines.length === 1 ? 24 : 0;
  const k = (h - top - foot - under) / (hi - lo || 1);
  const y0 = top + hi * k;
  const baseLine = Math.min(y0, h - foot);
  let svg = "";
  const marks = [];
  model.lines.forEach((l, s) => {
    const lens = l.values.map((v) => { const x = number(v); return x === null ? null : (x - Math.max(lo, filled ? 0 : lo > 0 ? lo : 0)) * k; });
    marks.push({ line: true, filled, xs, lens, y0: lo > 0 ? top + (hi - lo) * k : y0, base: baseLine, series: s });
    const cls = filled ? "mark" : `stroke s${s % 5}`;
    if (!model.selected) {
      svg += `<path class="${cls}"/>`;
    } else {
      // The whole stays visible in pale ink; what was chosen keeps its color.
      marks.push(marks.at(-1));
      svg += `<path class="${cls} off"/><path class="${cls}" clip-path="url(#sel${model.id})"/>`;
    }
  });
  if (model.selected) {
    const half = n > 1 ? step / 2 : w / 2;
    svg = `<clipPath id="sel${model.id}">${model.items.map((d, i) => (model.selected.has(d.code) ? `<rect x="${r(xs[i] - half)}" y="0" width="${r(half * 2 + 0.5)}" height="${h}"/>` : "")).join("")}</clipPath>${svg}`;
  }
  // Names at the end of each line, pushed apart.
  if (names) {
    const ends = model.lines.map((l, s) => {
      let i = l.values.length - 1;
      while (i > 0 && number(l.values[i]) === null) i--;
      return { s, label: l.label, y: marks[s].y0 - (marks[s].lens[i] ?? 0) + 5 };
    }).sort((a, b) => a.y - b.y);
    ends.forEach((e, i) => { if (i && e.y < ends[i - 1].y + 17) e.y = ends[i - 1].y + 17; });
    const over = ends.at(-1).y - (h - foot);
    if (over > 0) ends.forEach((e) => { e.y -= over; });
    for (const e of ends) svg += `<g class="name"><rect class="k${e.s % 5}" x="${r(w - names + 4)}" y="${r(e.y - 9)}" width="4" height="11"/>${label(w - names + 13, e.y, clip(e.label, 14, names - 14, 600), { size: 14, weight: 600 })}</g>`;
  }
  // A few words where they matter: the highest and the lowest point.
  if (model.lines.length === 1) {
    const values = model.lines[0].values.map(number);
    const m = marks[0];
    const best = values.indexOf(Math.max(...values.map((v) => v ?? -Infinity)));
    const worst = values.indexOf(Math.min(...values.map((v) => v ?? Infinity)));
    const put = (i, below) => {
      const half = textWidth(model.items[i].short, size + 1, 600) / 2;
      const x = Math.min(Math.max(xs[i], half), w - half);
      svg += `${label(x, m.y0 - m.lens[i] + (below ? 20 : -10), model.items[i].short, { size: size + 1, weight: 600, anchor: "middle", cls: "val halo" })}`;
    };
    if (best >= 0) put(best, false);
    if (!filled && worst >= 0 && worst !== best && Math.abs(xs[worst] - xs[best]) > 60) put(worst, true);
  }
  svg += `<line class="base" x1="0" x2="${r(w - names)}" y1="${r(baseLine)}" y2="${r(baseLine)}"/>`;
  const ticks = model.ticks;
  let last = -Infinity;
  for (const t of ticks) {
    const half = textWidth(t.text, size) / 2;
    const x = Math.min(Math.max(xs[t.i], half), w - names - half);
    if (x - half < last + 14) continue;
    svg += label(x, h - 8, t.text, { size, anchor: "middle", cls: "soft" });
    last = x + half;
  }
  const wide = n > 1 ? step : w;
  svg += model.items.map((_, i) => `<g data-i="${i}"><rect class="hit" x="${r(xs[i] - wide / 2)}" y="0" width="${r(wide)}" height="${h}"/><line class="needle" x1="${r(xs[i])}" x2="${r(xs[i])}" y1="${top - 6}" y2="${r(baseLine)}"/></g>`).join("");
  return {
    svg, height: h, marks,
    path(m, lens, tilt) {
      const wave = tilt ? (x) => Math.sin(x / 46) * 9 * tilt : () => 0;
      if (!m.filled) return track(m.xs, lens, m.y0, wave);
      // Close every stretch down to the base line.
      let d = "";
      let from = -1;
      for (let i = 0; i <= lens.length; i++) {
        const has = i < lens.length && lens[i] !== null;
        if (has && from < 0) from = i;
        if (!has && from >= 0) {
          if (i - from === 1) d += `M${r(m.xs[from] - 2)} ${r(m.y0)}V${r(m.y0 - lens[from])}H${r(m.xs[from] + 2)}V${r(m.y0)}Z`;
          else d += `${track(m.xs.slice(from, i), lens.slice(from, i), m.y0, wave)}L${r(m.xs[i - 1])} ${r(m.y0)}L${r(m.xs[from])} ${r(m.y0)}Z`;
          from = -1;
        }
      }
      return d;
    },
  };
}

/** Two dimensions: darker means more. */
function heat(model, w) {
  const size = 13;
  const nx = model.items.length;
  const ny = model.lines.length;
  const nameRoom = Math.min(Math.max(...model.lines.map((l) => textWidth(l.label, size))), w * 0.3);
  const left = nameRoom + 12;
  const step = (w - left) / nx;
  const row = Math.max(22, Math.min(38, step * 1.1));
  const gap = nx > 30 ? 1 : 2;
  const values = model.lines.map((l) => l.values.map(number));
  const flat = values.flat().filter((v) => v !== null);
  const lo = Math.min(...flat, model.fromZero ? 0 : Infinity);
  const hi = Math.max(...flat);
  const shade = (v) => (v === null ? 0 : hi === lo ? 1 : (v - lo) / (hi - lo));
  let svg = "";
  const marks = [];
  const jump = stride(model.items.map((d) => d.axis), step, size);
  values.forEach((line, y) => {
    svg += label(0, y * row + row / 2 + 4, clip(model.lines[y].label, size, nameRoom), { size });
    line.forEach((v, x) => {
      const i = y * nx + x;
      svg += `<g data-i="${i}"><rect class="cell${v === null ? " none" : ""}" x="${r(left + x * step)}" y="${r(y * row)}" width="${r(step - gap)}" height="${r(row - gap)}"/></g>`;
      marks.push({ cell: true, len: v === null ? 0 : 0.06 + 0.94 * shade(v) });
    });
  });
  model.items.forEach((d, x) => { if (x % jump === 0) svg += label(left + x * step + (step - gap) / 2, ny * row + 18, clip(d.axis, size, step * jump), { size, anchor: "middle", cls: "soft" }); });
  // The key: lowest and highest, in numbers.
  const y = ny * row + 36;
  const loText = model.say(lo === Infinity ? null : lo);
  svg += label(left, y + 11, loText, { size, cls: "soft" });
  const kx = left + textWidth(loText, size) + 8;
  for (let i = 0; i < 6; i++) svg += `<rect class="cell key" x="${r(kx + i * 18)}" y="${y}" width="17" height="12" fill-opacity="${r(0.06 + (0.94 * i) / 5)}"/>`;
  svg += label(kx + 6 * 18 + 7, y + 11, model.say(hi === -Infinity ? null : hi), { size, cls: "soft" });
  return { svg, height: y + 16, marks };
}

/** One number that fills its column. */
function big(model, w) {
  const text = model.total;
  const size = Math.min(210, Math.max(44, (w / textWidth(text, 100, 500, "Brygada")) * 98));
  const h = size * 0.86;
  return { svg: `<text class="big" x="${r(-size * 0.03)}" y="${r(size * 0.72)}" font-size="${r(size)}">${esc(text)}</text>`, height: h, marks: [] };
}

const KINDS = { bars, columns, area: series, line: series, heat, number: big };

/** Draws a model. `marks` are in the same order as the elements `.mark`, `.stroke` or `.cell`. */
export function draw(model, width, tall) {
  const out = KINDS[model.chart](model, Math.max(width, 200), tall);
  out.inner = DEFS + out.svg;
  out.width = Math.max(width, 200);
  return out;
}

/** Puts every mark in its final place, for paper and posters. */
export function finish(drawing) {
  const host = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  host.innerHTML = drawing.inner;
  settle(host, drawing)(1);
  return host;
}

/**
 * Gives a function that draws the marks of `svg` at a moment from 0 to 1. `before` has the lengths
 * of the last drawing by name of mark.
 */
export function settle(svg, drawing, before) {
  const nodes = [...svg.querySelectorAll(".mark, .stroke, .cell:not(.key)")];
  return (u) => {
    const tilt = lean(u);
    drawing.marks.forEach((m, i) => {
      const node = nodes[i];
      if (!node) return;
      if (m.cell) {
        const from = before?.get(m.name) ?? 0;
        node.setAttribute("fill-opacity", r(Math.max(0, Math.min(1, level(u, from, m.len)))));
      } else if (m.line) {
        const old = before?.get(m.name);
        const lens = u >= 1 ? m.lens : m.lens.map((len, k) => (len === null ? null : level(u, old?.[k] ?? 0, len)));
        node.setAttribute("d", drawing.path(m, lens, tilt));
      } else {
        // Neighbours lean to opposite sides, as glasses on a shaken table would.
        node.setAttribute("d", drawing.path(m, level(u, before?.get(m.name) ?? 0, m.len), i % 2 ? tilt : -tilt));
      }
    });
  };
}
