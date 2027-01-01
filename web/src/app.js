// The page: front, reading, a question when one is needed, and the report.

import { h, act, openMenu, closeMenu, choices } from "./dom.js";
import { Format } from "./format.js";
import { Desk } from "./desk.js";
import { Board } from "./board.js";
import { question } from "./model.js";
import { SHAPES, logo } from "./logo.js";
import { still } from "./motion.js";
import { drawFront } from "./front.js";
import { exportMenu } from "./export.js";
import { posterMenu } from "./poster.js";
import { linkTo, readLink } from "./link.js";
import { EXAMPLES, borrow } from "./examples.js";

const LANGS = ["en", "pt-BR", "es"];
const SAMPLE_ROWS = 1000000;
const LARGE = 300 * 1024 * 1024;
const base = new URL("../", import.meta.url);

const page = document.querySelector("#page");
const picker = document.querySelector("#file");
const state = { view: "front", file: null, sample: false, profile: null, board: null, options: {}, link: readLink() };
let format;
let desk;
const t = (k, v) => format.t(k, v);

// Language ----------------------------------------------------------------------------------------

function pickLanguage() {
  const match = (x) => LANGS.find((l) => l.toLowerCase() === x?.toLowerCase()) ?? LANGS.find((l) => l.split("-")[0] === x?.toLowerCase().split("-")[0]);
  const asked = match(new URLSearchParams(location.search).get("lang"));
  let saved;
  try {
    if (asked) localStorage.setItem("lang", asked);
    saved = match(localStorage.getItem("lang"));
  } catch { /* Storage can be turned off; the choice then lasts for this page. */ }
  const own = document.documentElement.dataset.page;
  return asked ?? saved ?? (own !== "en" ? own : navigator.languages.map(match).find(Boolean) ?? "en");
}

async function setLanguage(lang) {
  const words = await (await fetch(new URL(`i18n/${lang}.json`, base))).json();
  format = new Format(lang, words);
  document.documentElement.lang = lang;
  document.title = `${t("title")} · Draculytics`;
}

// Front -------------------------------------------------------------------------------------------

function front() {
  state.view = "front";
  document.body.className = "front";
  const lines = t("dropLines").split("|").flatMap((x, i) => (i ? [h("br"), x] : [x]));
  const brand = h("p", { class: "brand" });
  brand.innerHTML = logo(38);
  brand.append("Draculytics");
  const wanted = state.link ? h("p", { class: "waiting" }, format.count("linkWaiting", state.link.length)) : null;
  page.replaceChildren(
    h("div", { class: "hanging", id: "hanging" }),
    h("div", { class: "invite" }, brand, h("h1", {}, lines), h("p", { class: "pick" }, act(t("choose"), () => picker.click())), h("p", { class: "soft stays" }, t("stays")), wanted),
    h("div", { class: "aside" },
      h("section", { class: "sample" }, h("h2", {}, t("sampleName")), h("p", { class: "soft" }, t("sampleAbout")), h("p", {}, act(t("sampleOpen"), openSample))),
      examples()),
    footer(),
  );
  drawFront(document.querySelector("#hanging"), format);
}

/** Three invented files, one of each kind, for whoever came without one. */
function examples() {
  const size = format.nf({ style: "unit", unit: "megabyte", maximumFractionDigits: 0 });
  return h("section", { class: "examples" }, h("h2", {}, t("examples.title")), h("ul", {}, EXAMPLES.map((x) => {
    const name = t(`examples.${x.id}`);
    return h("li", {}, act(name, () => load({ example: x })),
      h("span", { class: "soft" }, `${x.format}, ${t(`examples.${x.id}Rows`, { n: format.number(x.rows) })}`),
      h("a", { class: "soft", href: exampleUrl(x), download: x.file, "aria-label": `${t("examples.save")}: ${name}, ${size.format(x.bytes / 1e6)}` }, `${t("examples.save")}, ${size.format(x.bytes / 1e6)}`));
  })));
}

const exampleUrl = (x) => new URL(`examples/${x.file}`, base).href;

function footer() {
  const text = t("share.text");
  const url = new URL(format.lang === "en" ? "./" : `${format.lang}/`, base).href;
  const out = (href, label) => h("a", { href, target: "_blank", rel: "noopener" }, label);
  const phone = navigator.share && matchMedia("(pointer: coarse)").matches;
  return h("footer", {},
    h("p", { class: "since" }, t("footer.since")),
    h("p", {}, `${t("footer.by")} `, out("https://x.com/felipebossolani", "Felipe Bossolani"), ", ", out("https://github.com/felipebossolani", "GitHub"), ", ", out("https://github.com/felipebossolani/draculytics", t("footer.source"))),
    h("p", {}, `${t("footer.share")}: `, phone
      ? act(t("poster.share"), () => navigator.share({ title: "Draculytics", text, url }).catch(() => {}))
      : [out(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "X"), ", ", out(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "WhatsApp"), ", ", h("a", { href: `mailto:?subject=${encodeURIComponent(text)}&body=${encodeURIComponent(url)}` }, t("share.email"))]),
    h("p", { class: "langs", "aria-label": t("footer.language") }, [["en", "English"], ["pt-BR", "Português"], ["es", "Español"]].map(([code, name], i) => [i ? " " : "", h("button", { type: "button", class: "act", lang: code, "aria-pressed": String(code === format.lang), onClick: () => relanguage(code) }, name)])),
    h("p", { class: "independent" }, t("footer.independent")));
}

async function relanguage(lang) {
  try { localStorage.setItem("lang", lang); } catch { /* Same as above. */ }
  const url = new URL(location.href);
  if (url.searchParams.has("lang")) { url.searchParams.delete("lang"); history.replaceState(null, "", url); }
  await setLanguage(lang);
  if (state.view === "report") report(state.board.figures, state.board.filters);
  else front();
}

// Reading -----------------------------------------------------------------------------------------

const baseName = (name) => name.replace(/\.(csv|tsv|txt|xlsx|xlsm|parquet|pq)$/i, "").replace(/[_]+/g, " ").trim() || name;

function openFiles(files) {
  if (state.view === "loading") return;
  if (files.length > 1) { failed("many"); return; }
  const file = files[0];
  if (!file) return;
  if (file.size > LARGE) { warnLarge(file); return; }
  load({ file });
}

function warnLarge(file) {
  document.body.className = "plain";
  const size = format.nf({ style: "unit", unit: "megabyte", maximumFractionDigits: 0 }).format(file.size / 1048576);
  page.replaceChildren(h("div", { class: "asking" }, h("h1", {}, t("large", { name: file.name, size })), h("p", { class: "answers" }, act(t("largeGo"), () => load({ file })), act(t("cancel"), front))), footer());
}

const openSample = () => load({ sample: true });

/** The logo closes on the file once, and then its bars fill as the file is read. */
function loading(name, first) {
  state.view = "loading";
  document.body.className = "plain";
  const jaw = h("div", { class: "jaw" });
  jaw.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><clipPath id="level"><rect id="blood" x="0" y="9" width="64" height="47"/></clipPath><path class="empty" d="${SHAPES.join("")}"/><path class="full" d="${SHAPES.join("")}" clip-path="url(#level)"/></svg>`;
  const words = h("p", { class: "doing", role: "status" }, t(`load.${first}`, { name }));
  const percent = h("p", { class: "percent" }, "");
  page.replaceChildren(h("div", { class: "reading" }, h("div", { class: "bite" }, jaw, h("div", { class: "sheet" }, h("span", {}, name))), percent, words, h("p", { class: "soft" }, t("load.aside")), h("p", {}, act(t("cancel"), () => { state.fetching?.abort(); desk.cancel(); front(); }))));
  const blood = jaw.querySelector("#blood");
  let phase = "";
  desk.onprogress = (p) => {
    // A borrowed file has already travelled when it is opened.
    const done = p.phase === "reading" ? 0.15 + p.done * 0.85 : first === "fetching" && p.phase === "opening" ? 0.15 : p.done * 0.15;
    blood.setAttribute("height", 47 * done);
    percent.textContent = format.nf({ style: "percent" }).format(done);
    if (p.phase !== phase) { phase = p.phase; words.textContent = t(`load.${phase}`, { name }); }
  };
  desk.onprogress({ phase: first, done: 0 });
}

async function load({ file, sample = false, example }) {
  closeMenu();
  state.board?.close();
  Object.assign(state, { file, sample, board: null, options: {}, title: sample ? t("sampleName") : example ? t(`examples.${example.id}`) : baseName(file.name) });
  loading(sample ? t("sampleName") : example ? example.file : file.name, sample ? "inventing" : example ? "fetching" : "opening");
  const bite = new Promise((done) => setTimeout(done, still() ? 0 : 620));
  try {
    if (example) {
      const { signal } = state.fetching = new AbortController();
      file = state.file = await borrow(example, exampleUrl(example), signal, (done) => desk.onprogress({ phase: "fetching", done }));
    }
    const profile = await desk.do("open", { file, sample: sample ? SAMPLE_ROWS : 0, options: {} });
    await bite;
    if (profile.sheet) state.options.sheet = profile.sheet;
    await begin(profile);
  } catch (error) {
    if (error.code !== "cancelled") failed(error.code ?? "damaged", error);
  }
}

/** Reads the same file with other choices, such as another sheet. */
async function again(options) {
  Object.assign(state.options, options);
  try {
    await begin(await desk.do("again", { options: state.options }));
  } catch (error) {
    failed(error.code ?? "damaged", error);
  }
}

function failed(code, error) {
  if (error && !error.code) console.error(error);
  state.view = "error";
  document.body.className = "plain";
  const known = `error.${code}` in format.words ? code : "damaged";
  page.replaceChildren(h("div", { class: "asking", role: "alert" }, h("h1", {}, t(`error.${known}`)), `error.${known}More` in format.words ? h("p", { class: "soft" }, t(`error.${known}More`)) : null, h("p", { class: "answers" }, act(t("error.back"), () => { front(); picker.click(); }), act(t("sampleOpen"), openSample))), footer());
}

// Questions that only the reader can answer ---------------------------------------------------------

async function begin(profile) {
  state.profile = profile;
  const open = profile.columns.map((c, i) => ({ c, i })).filter(({ c }) => c.ask);
  if (open.length) { doubt(open[0], open.length); return; }
  const figures = await firstFigures();
  state.title = profile.format === "xlsx" && profile.title ? profile.title : state.title;
  report(figures);
}

/** Dates and numbers that can be read two ways. Guessing would be easier, and wrong half of the time. */
function doubt({ c, i }, left) {
  state.view = "ask";
  document.body.className = "plain";
  state.doubts = Math.max(state.doubts ?? 0, left);
  const fix = async (part) => {
    await desk.do("calls", { list: [{ op: "fix", col: i, kind: c.kind, ...part }] });
    const [profile] = await desk.do("calls", { list: [{ op: "profile" }] });
    if (!profile.columns.some((x) => x.ask)) state.doubts = 0;
    await begin(profile);
  };
  let text;
  let answers;
  if (c.ask === "order") {
    const [, a, b, y] = c.example.match(/(\d{1,2})\D(\d{1,2})(?:\D(\d{2,4}))?/) ?? [null, 1, 2, null];
    const say = (day, month) => format.df({ day: "numeric", month: "long", ...(y ? { year: "numeric" } : {}) }).format(Date.UTC(y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : 2024, month - 1, day));
    const [first, second] = [say(Number(a), Number(b)), say(Number(b), Number(a))];
    text = t("ask.order", { name: c.name, value: c.example, a: first, b: second });
    answers = [act(first, () => fix({ order: "dmy" })), act(second, () => fix({ order: "mdy" }))];
  } else {
    const digits = c.example.replace(/[^\d.,]/g, "");
    const mark = digits.includes(",") ? "," : ".";
    const other = mark === "," ? "." : ",";
    text = t("ask.decimal", { name: c.name, value: c.example });
    answers = [
      act(format.value(digits.replaceAll(mark, ""), c.unit), () => fix({ decimal: other })),
      act(format.value(digits.replace(mark, "."), c.unit, { digits: 3 }), () => fix({ decimal: mark })),
    ];
  }
  page.replaceChildren(h("div", { class: "asking" },
    h("h1", {}, text),
    h("p", { class: "answers" }, answers),
    h("p", { class: "soft" }, t(`ask.${c.ask}Why`), state.doubts > 1 ? ` ${t("ask.step", { n: state.doubts - left + 1, all: state.doubts })}` : "")));
  page.querySelector(".answers button").focus();
}

// Report ------------------------------------------------------------------------------------------

/** The questions of the link, or the ones the engine finds worth asking. */
async function firstFigures() {
  const columns = state.profile.columns;
  const at = (name) => columns.findIndex((c) => c.name === name);
  state.missing = [];
  if (state.link) {
    const found = [];
    for (const q of state.link) {
      const names = [q.col, q.by, q.split].filter((n) => n !== null);
      const lost = names.filter((n) => at(n) < 0);
      if (lost.length) { state.missing.push(...lost); continue; }
      found.push(question({ ...q, col: q.col === null ? 0 : at(q.col), by: q.by === null ? -1 : at(q.by), split: q.split === null ? -1 : at(q.split) }));
    }
    state.missing = [...new Set(state.missing)];
    state.link = null;
    if (found.length) return found;
  }
  if (state.sample) {
    const [when, moon, village, volume, age] = ["visited_at", "moon_day", "village", "volume_ml", "donor_age"].map(at);
    return [
      { agg: "sum", col: volume, by: when, grain: 3, chart: "area" },
      { agg: "max", col: age },
      { agg: "sum", col: volume, by: village, grain: 0, chart: "bars" },
      { agg: "sum", col: volume, by: moon, grain: 9, chart: "columns" },
      { agg: "rows", by: when, grain: 8, split: when, split_grain: 7, chart: "heat" },
    ].map(question);
  }
  const [list] = await desk.do("calls", { list: [{ op: "suggest" }] });
  return list.map((q) => question({ ...q, chart: "" }));
}

/** The number at the top: the best total of the file, or how many rows it has. */
function headlineOf(profile) {
  const c = profile.columns[profile.measure];
  return question(c ? { agg: c.level ? "avg" : "sum", col: profile.measure } : { agg: "rows" });
}

async function report(figures, filters) {
  state.view = "report";
  document.body.className = "report";
  const { profile } = state;
  state.board?.close();
  const nodes = {
    bar: h("div", { role: "status" }),
    asker: h("p", { class: "asker" }),
    figures: h("div", { class: "figures" }),
    total: h("p", { class: "total" }),
    totalOf: h("p", { class: "total-of" }),
    composer: h("section", { class: "composer", "aria-label": t("ask.title") }),
    notice: h("p", { class: "notice", role: "status" }),
  };
  state.nodes = nodes;
  const menuWord = (label, build) => { const b = h("button", { type: "button", class: "act", "aria-haspopup": "dialog", "aria-expanded": "false" }, label); b.addEventListener("click", () => openMenu(b, label, build)); return b; };
  const brand = h("button", { type: "button", class: "brand", "aria-label": t("menu.new"), onClick: startOver });
  brand.innerHTML = logo(24, "logo ink");
  brand.append("Draculytics");
  const context = () => ({ board: state.board, desk, format, title: state.title, headline: state.board.headline, sample: state.sample });
  page.replaceChildren(
    h("header", { class: "running" }, brand, h("nav", {},
      menuWord(t("menu.export"), (p) => exportMenu(p, context())),
      act(t("menu.print"), () => window.print()),
      menuWord(t("menu.poster"), (p) => posterMenu(p, context())),
      act(t("menu.link"), copyLink),
      act(t("menu.new"), startOver))),
    nodes.notice,
    h("section", { class: "masthead" },
      h("div", { class: "lead" }, h("h1", {}, state.title), nodes.total, nodes.totalOf),
      h("div", { class: "index" }, index(profile), notes(profile))),
    h("div", { class: "filters" }, nodes.bar, nodes.asker),
    nodes.composer,
    nodes.figures,
    footer(),
  );
  const board = new Board({
    root: nodes.figures, bar: nodes.bar, format, profile, editable: true, headline: headlineOf(profile),
    ask: (list) => desk.do("calls", { list }),
    actions: {
      values: async (col, grain, text) => {
        const [found, probe] = await desk.do("calls", { list: [{ op: "values", col, grain, text, limit: 60 }, { op: "ask", by: col, grain, limit: 1 }] });
        return { ...found, width: probe.a.width };
      },
      image: (f) => openMenu(f.node.querySelector(".foot button:nth-last-of-type(2)"), t("menu.poster"), (p) => posterMenu(p, context(), f)),
    },
    figures: figures.map((f) => f.q ?? f),
  });
  state.board = board;
  if (filters) board.filters = filters;
  board.onchange = () => {
    const all = format.value(board.total.values[0], board.headline.agg === "rows" ? 0 : profile.columns[board.headline.col].unit);
    nodes.total.textContent = all;
    nodes.total.dataset.long = all.length > 18 ? "2" : all.length > 12 ? "1" : "0";
    nodes.totalOf.textContent = `${board.headline.agg === "rows" ? t("agg.rows") : `${t(`agg.${board.headline.agg}`)} ${profile.columns[board.headline.col].name}`}`;
    if (!board.figures.length) nodes.figures.replaceChildren(h("p", { class: "nothing" }, t("blankReport")));
  };
  composer();
  if (state.missing?.length) notice(t("linkMissing", { names: state.missing.join(", ") }));
  await board.refresh();
  document.fonts.ready.then(() => board.render(false));
}

function notice(text) {
  state.nodes.notice.textContent = text;
  clearTimeout(state.quiet);
  state.quiet = setTimeout(() => { state.nodes.notice.textContent = ""; }, 8000);
}

/** The line where a new question is written. Its answer is a draft until it is pinned. */
function composer() {
  const { board, nodes, profile } = state;
  const best = board.headline;
  const text = profile.columns.findIndex((c) => c.kind === "text" && c.distinct > 1);
  const start = () => question({ agg: best.agg, col: best.col, by: text, grain: 0 });
  const drawn = h("div", { class: "draft" });
  board.draftRoot = drawn;
  const idle = () => {
    board.draft = null;
    nodes.composer.replaceChildren();
    nodes.asker.hidden = false;
  };
  const ask = async () => {
    nodes.asker.hidden = true;
    nodes.composer.replaceChildren(drawn, h("p", { class: "answers" },
      act(t("pin"), async () => {
        const q = board.draft.q;
        idle();
        const f = await board.add(q);
        f.node.scrollIntoView({ block: "center", behavior: still() ? "auto" : "smooth" });
      }),
      act(t("discard"), () => { idle(); nodes.asker.firstChild.focus(); board.refresh(); })));
    board.draft = board.figure({ q: start() });
    await board.refresh();
    drawn.scrollIntoView({ block: "nearest" });
    drawn.querySelector(".word")?.focus();
  };
  nodes.asker.replaceChildren(act(t("ask.title"), ask));
  idle();
}

function startOver() {
  closeMenu();
  state.board?.close();
  state.board = null;
  desk.cancel();
  history.replaceState(null, "", location.pathname + location.search);
  front();
  scrollTo(0, 0);
}

async function copyLink() {
  const url = linkTo(state.board.figures, state.profile.columns);
  try {
    await navigator.clipboard.writeText(url);
    notice(t("linkCopied"));
  } catch {
    history.replaceState(null, "", url);
    notice(t("linkFailed"));
  }
}

/** What each column is, as the contents page of the report. */
function index(profile) {
  const SHOWN = 9;
  const rows = profile.columns.map((c, i) => h("tr", { hidden: i >= SHOWN }, h("th", { scope: "row" }, c.name), h("td", {}, kindWord(c, i)), h("td", {}, inside(c), flaws(c, i))));
  const rest = profile.columns.length - SHOWN;
  const more = rest > 0 ? act(format.count("index.all", rest), () => {
    const closed = rows[SHOWN].hidden;
    rows.forEach((r, i) => { if (i >= SHOWN) r.hidden = !closed; });
    more.textContent = closed ? t("index.less") : format.count("index.all", rest);
  }) : null;
  const sheet = profile.sheets.length > 1 ? h("p", { class: "sheets" }, `${t("sheet")} `, sheetWord(profile)) : null;
  return [h("p", { class: "size" }, `${format.count("rows", profile.rows)}, ${format.count("columns", profile.columns.length)}`), sheet,
    h("table", {}, h("thead", { class: "unseen" }, h("tr", {}, [t("index.column"), t("index.kind"), t("index.range")].map((x) => h("th", { scope: "col" }, x)))), h("tbody", {}, rows)), more];
}

function sheetWord(profile) {
  const b = h("button", { type: "button", class: "act", "aria-haspopup": "dialog", "aria-expanded": "false" }, profile.sheets[profile.sheet]);
  b.addEventListener("click", () => openMenu(b, t("sheet.choose"), (p) => p.append(choices(profile.sheets.map((name, i) => ({ text: name, on: i === profile.sheet, pick: () => { closeMenu(); again({ sheet: i }); } }))))));
  return b;
}

function inside(c) {
  if (c.kind === "text") return c.distinct === 0 ? t("empty") : c.distinct <= 3 ? c.top.join(", ") : format.count("index.distinct", c.distinct);
  if (c.min === undefined) return t("empty");
  const [from, to] = [format.value(c.min, c.unit, { short: c.kind === "number" }), format.value(c.max, c.unit, { short: c.kind === "number" })];
  return from === to ? from : t("index.to", { from, to });
}

function flaws(c, i) {
  const out = [];
  if (c.blanks) out.push(h("span", { class: "soft" }, `, ${format.count("index.blanks", c.blanks)}`));
  if (c.bad) {
    const b = h("button", { type: "button", class: "act bad", "aria-haspopup": "dialog", "aria-expanded": "false" }, format.count("index.bad", c.bad));
    b.addEventListener("click", async () => {
      const [list] = await desk.do("calls", { list: [{ op: "bad", col: i }] });
      openMenu(b, t("bad.title", { name: c.name }), (p) => {
        p.append(h("h3", {}, t("bad.title", { name: c.name })), h("p", { class: "soft" }, t("bad.about")),
          h("div", { class: "scroll", tabindex: "0" }, h("table", {}, h("tbody", {}, list.map((x) => h("tr", {}, h("th", { scope: "row" }, t("bad.line", { n: format.number(x.line) })), h("td", {}, x.text)))))),
          c.bad > list.length ? h("p", { class: "soft" }, format.count("bad.more", c.bad - list.length)) : "");
        return p.querySelector(".scroll");
      });
    });
    out.push(", ", b);
  }
  return out;
}

function kindWord(c, i) {
  if (state.profile.format === "snapshot") return t(`kind.${c.kind}`);
  const b = h("button", { type: "button", class: "act", "aria-haspopup": "dialog", "aria-expanded": "false", "aria-label": `${t(`kind.${c.kind}`)}. ${t("index.fix", { name: c.name })}` }, t(`kind.${c.kind}`));
  const now = c.kind === "number" ? `number${c.decimal}` : c.kind === "date" ? c.order : "text";
  const ways = [["fix.text", "text", { kind: "text" }], ["fix.numberPoint", "number.", { kind: "number", decimal: "." }], ["fix.numberComma", "number,", { kind: "number", decimal: "," }], ["fix.dmy", "dmy", { kind: "date", order: "dmy" }], ["fix.mdy", "mdy", { kind: "date", order: "mdy" }]];
  b.addEventListener("click", () => openMenu(b, t("index.fix", { name: c.name }), (p) => p.append(choices(ways.map(([key, id, part]) => ({
    text: t(key), on: id === now,
    pick: async () => {
      closeMenu();
      const [, profile] = await desk.do("calls", { list: [{ op: "fix", col: i, ...part }, { op: "profile" }] });
      state.profile = profile;
      report(await firstFigures());
    },
  }))))));
  return b;
}

/** What was left out and why, so that no total is a surprise. */
function notes(p) {
  const out = [];
  if (p.totalRows) out.push([fillLines(p), " ", act(t("note.keep"), () => again({ keep_totals: true }))]);
  if (p.keepTotals && p.format !== "parquet") out.push([t("note.kept"), " ", act(t("note.drop"), () => again({ keep_totals: false }))]);
  if (p.wideRows) out.push(format.count("note.wide", p.wideRows, { line: format.number(p.wideLine) }));
  if (p.nested.length) out.push(t("note.nested", { names: p.nested.join(", ") }));
  if (p.quotesOff) out.push(t("note.quotes"));
  if (!p.header) out.push(t("note.noHeader"));
  return out.length ? h("div", { class: "notes" }, out.map((x) => h("p", {}, x))) : null;
}

function fillLines(p) {
  const lines = p.totals.map((x) => format.number(x.line)).join(", ") + (p.totalRows > p.totals.length ? "…" : "");
  return format.count("note.totals", p.totalRows, { lines });
}

// Beginning ---------------------------------------------------------------------------------------

function listenForFiles() {
  let inside = 0;
  const carries = (e) => e.dataTransfer?.types.includes("Files");
  addEventListener("dragenter", (e) => { if (carries(e)) { inside++; document.documentElement.classList.add("over"); } });
  addEventListener("dragleave", (e) => { if (carries(e) && --inside <= 0) { inside = 0; document.documentElement.classList.remove("over"); } });
  addEventListener("dragover", (e) => { if (carries(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } });
  addEventListener("drop", (e) => {
    if (!carries(e)) return;
    e.preventDefault();
    inside = 0;
    document.documentElement.classList.remove("over");
    openFiles([...e.dataTransfer.files]);
  });
  picker.addEventListener("change", () => { openFiles([...picker.files]); picker.value = ""; });
}

await setLanguage(pickLanguage());
desk = new Desk();
listenForFiles();
front();
let wide = innerWidth;
addEventListener("resize", () => { if (state.view === "front" && innerWidth !== wide) { wide = innerWidth; drawFront(document.querySelector("#hanging"), format); } });
document.fonts.ready.then(() => { if (state.view === "front") drawFront(document.querySelector("#hanging"), format); });
if ("serviceWorker" in navigator && !["localhost", "127.0.0.1"].includes(location.hostname)) navigator.serviceWorker.register(new URL("sw.js", base)).catch(() => {});
