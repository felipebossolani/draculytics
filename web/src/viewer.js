// The exported page. Everything it needs is in the file itself.

import { h } from "./dom.js";
import { Format } from "./format.js";
import { Board } from "./board.js";
import { Engine } from "./engine.js";
import { logo } from "./logo.js";

const read = (id) => document.getElementById(id)?.textContent ?? "";

async function unpack(text) {
  const raw = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

const report = JSON.parse(read("report"));
const format = new Format(report.lang, report.words);
const t = (k, v) => format.t(k, v);

let ask = null;
if (report.full) {
  const engine = await Engine.load(await unpack(read("engine")));
  const data = await unpack(read("data"));
  engine.start(data.length);
  engine.push(data);
  engine.open();
  ask = async (list) => list.map((c) => engine.call(c));
}

const bar = h("div", { role: "status" });
const figures = h("div", { class: "figures" });
const total = h("p", { class: "total" });
const brand = h("p", { class: "brand" });
brand.innerHTML = logo(24, "logo ink");
brand.append("Draculytics");
const { headline, columns } = report;
document.querySelector("#page").replaceChildren(
  h("header", { class: "running" }, brand, h("p", { class: "soft" }, t("export.stamp", { date: format.df({ dateStyle: "long", timeZone: undefined }).format(report.made) }))),
  h("section", { class: "masthead" }, h("div", { class: "lead" }, h("h1", {}, report.title), total, h("p", { class: "total-of" }, headline.agg === "rows" ? t("agg.rows") : `${t(`agg.${headline.agg}`)} ${columns[headline.col].name}`)),
    h("div", { class: "index" }, h("p", { class: "size" }, format.count("rows", report.rows)), report.full ? null : h("p", { class: "soft" }, t("export.summarized")))),
  h("div", { class: "filters" }, bar), figures,
  h("footer", {}, h("p", { class: "since" }, t("footer.since")), h("p", {}, "felipebossolani.github.io/draculytics")),
);
const board = new Board({ root: figures, bar, format, profile: { columns, rows: report.rows }, ask, headline, figures: report.figures });
for (const f of report.filters) board.filters.set(`${f.col}:${f.grain}`, f);
board.kept = report.kept;
board.total = report.total;
board.onchange = () => {
  const text = format.value(board.total.values[0], headline.agg === "rows" ? 0 : columns[headline.col].unit);
  total.textContent = text;
  total.dataset.long = text.length > 18 ? "2" : text.length > 12 ? "1" : "0";
};
await document.fonts.ready;
await board.refresh();
