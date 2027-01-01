// The report as one HTML file: type, engine and data inside, and no way to reach the network.

import { h, act } from "./dom.js";
import { request } from "./model.js";

const base = new URL("../", import.meta.url);
const SMALLEST = 5;

const bytesOf = async (path) => new Uint8Array(await (await fetch(new URL(path, base))).arrayBuffer());
const textOf = async (path) => (await fetch(new URL(path, base))).text();

export async function base64(bytes) {
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([bytes]));
  });
  return url.slice(url.indexOf(",") + 1);
}

const squeeze = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());

/** Type faces as part of the style sheet. */
export async function embeddedFonts() {
  let css = await textOf("fonts.css");
  for (const [whole, path] of [...css.matchAll(/url\(([^)]+)\)/g)]) css = css.replace(whole, `url(data:font/woff2;base64,${await base64(await bytesOf(path))})`);
  return css;
}

const safe = (value) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export const fileName = (title, end) => `${title.normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").trim().slice(0, 80) || "report"}${end}`;

export function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Questions with columns renumbered to the ones that travel. */
function renumber(q, cols) {
  const at = (i) => (i < 0 ? -1 : cols.indexOf(i));
  return { ...q, col: q.agg === "rows" ? 0 : at(q.col), by: at(q.by), split: at(q.split), where: q.where.map((w) => ({ ...w, col: at(w.col) })) };
}

async function gather({ board, desk, format, title }, full) {
  const cols = board.used();
  if (!cols.length) cols.push(0);
  const report = {
    title, lang: format.lang, words: format.words, full, made: Date.now(), rows: board.profile.rows, kept: board.kept,
    headline: renumber(board.headline, cols),
    figures: board.figures.map((f) => ({ q: renumber(f.q, cols) })),
    filters: [...board.filters.values()].map((f) => ({ ...f, col: cols.indexOf(f.col) })),
    columns: cols.map((i) => { const { name, kind, unit, scale, timed, few, grain, distinct, level } = board.columns[i]; return { name, kind, unit, scale, timed, few, grain, distinct, level }; }),
  };
  if (full) return { report, data: await squeeze(await desk.do("raw", { request: { op: "snapshot", cols } })) };
  const answers = await desk.do("calls", { list: [...board.plan(), request(board.headline, board.skip(null)), ...board.figures.map((f) => request(f.q, board.skip(f), { min_rows: SMALLEST }))].map((c) => c) });
  const own = answers.slice(-board.figures.length - 1);
  report.total = own[0];
  report.figures.forEach((f, i) => { f.answer = own[i + 1]; });
  return { report, data: null };
}

async function bind({ report, data }) {
  const [fonts, style, chart, viewer] = await Promise.all([embeddedFonts(), textOf("style.css"), textOf("chart.css"), textOf("viewer.js")]);
  const engine = data ? await base64(await squeeze(await bytesOf("engine.wasm"))) : "";
  const digest = await base64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(viewer))));
  const policy = `default-src 'none'; script-src 'sha256-${digest}' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'`;
  const parts = [
    `<!DOCTYPE html>\n<html lang="${report.lang}">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${policy}">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="generator" content="Draculytics">\n<title>${esc(report.title)}</title>\n<style>${fonts}${style}${chart}</style>\n</head>\n<body class="report">\n<main id="page"></main>\n`,
    `<script type="application/json" id="report">${safe(report)}</script>\n`,
    data ? `<script type="text/plain" id="engine">${engine}</script>\n<script type="text/plain" id="data">${await base64(data)}</script>\n` : "",
    `<script type="module">${viewer}</script>\n</body>\n</html>\n`,
  ];
  return new Blob(parts, { type: "text/html" });
}

export function exportMenu(panel, context) {
  const { board, format, title } = context;
  const t = (k, v) => format.t(k, v);
  panel.classList.add("wide");
  const names = board.used().map((i) => board.columns[i].name).join(", ");
  const extremes = board.figures.some((f) => ["min", "max"].includes(f.q.agg));
  const size = h("p", { class: "soft" }, t("export.making"));
  const status = h("p", { role: "status" });
  const make = async (full) => {
    status.textContent = t("export.making");
    try {
      const blob = await bind(full ? await ready : await gather(context, false));
      const name = fileName(title, full ? ".html" : ` (${t("export.summary").toLowerCase()}).html`);
      save(blob, name);
      status.textContent = t("export.made", { name });
    } catch (error) {
      console.error(error);
      status.textContent = t("export.failed");
    }
  };
  const ready = gather(context, true);
  ready.then(({ data }) => {
    const mb = (data.length * 4) / 3 / 1048576 + 0.9;
    size.textContent = t("export.size", { size: format.nf({ style: "unit", unit: "megabyte", maximumFractionDigits: mb < 10 ? 1 : 0 }).format(mb) });
  }, () => { size.textContent = t("export.failed"); });
  const first = act(t("export.make"), () => make(true), { "aria-label": `${t("export.make")}: ${t("export.full")}` });
  panel.append(
    h("h3", {}, t("export.title")), h("p", { class: "soft" }, t("export.about")),
    h("section", {}, h("h4", {}, t("export.full")), h("p", {}, t("export.fullAbout", { names })), size, first),
    h("section", {}, h("h4", {}, t("export.summary")), h("p", {}, t("export.summaryAbout"), extremes ? ` ${t("export.extremes")}` : ""), act(t("export.make"), () => make(false), { "aria-label": `${t("export.make")}: ${t("export.summary")}` })),
    status);
  return first;
}
