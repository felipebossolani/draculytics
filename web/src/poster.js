// A chart or the whole report as an image, signed.

import { h, act } from "./dom.js";
import { draw, finish, textWidth } from "./charts.js";
import { compose } from "./board.js";
import { plain } from "./sentence.js";
import { SHAPES } from "./logo.js";
import { embeddedFonts, fileName, save } from "./export.js";

const X = "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z";
const DAY = { paper: "#F4EDDD", ink: "#17130F", soft: "#6B6153", red: "#A3121F", pale: "#CFC5B0", c1: "#1F6AA5", c2: "#A8761A", c3: "#8A4A9C", c4: "#2C8557" };
const NIGHT = { paper: "#000000", ink: "#E9E0CD", soft: "#9C927F", red: "#D22B38", pale: "#3D3830", c1: "#4A90CC", c2: "#B98A2E", c3: "#A56BB8", c4: "#3E9E6C" };

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const say = (x, y, text, size, cls = "", weight = 400) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" class="${cls}">${esc(text)}</text>`;

/** Breaks a title into lines that fit. */
export function wrap(text, size, room, most = 4) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (textWidth(next, size, 500, "Brygada") <= room || !lines.at(-1)) lines[lines.length - 1] = next;
    else if (lines.length < most) lines.push(word);
    else { lines[most - 1] += "…"; break; }
  }
  return lines;
}

const inner = (drawing) => new XMLSerializer().serializeToString(finish(drawing)).replace(/^<svg[^>]*>|<\/svg>$/g, "");

function signature(w, y) {
  return `<g transform="translate(0 ${y})"><line x1="0" x2="${w}" y1="0" y2="0" class="rule"/><g transform="translate(0 15) scale(.34)"><path d="${SHAPES.join("")}" class="red"/></g>${say(30, 33, "Draculytics", 17, "serif", 600)}<g transform="translate(${w - textWidth("@felipebossolani", 13) - 18} 21) scale(.58)"><path d="${X}" class="ink"/></g><text x="${w}" y="32" font-size="13" text-anchor="end">@felipebossolani</text>${say(0, 58, "felipebossolani.github.io/draculytics", 13, "soft")}</g>`;
}

function onlyLine(board, format) {
  const text = [...board.bar.querySelectorAll(".only")].map((x) => [...x.childNodes].filter((n) => !(n instanceof HTMLButtonElement)).map((n) => n.textContent).join("").trim()).join(", ");
  return text ? `${format.t("only")} ${text}` : "";
}

function single({ board, format }, f) {
  const W = 592;
  const H = 772;
  const model = board.model(f);
  const title = wrap(plain(format, board.columns, f.q), 38, W);
  let y = 30;
  let s = "";
  for (const line of title) { s += say(0, y, line, 38, "serif", 500); y += 41; }
  const only = onlyLine(board, format);
  if (only) { s += say(0, y - 6, only, 14, "soft"); y += 20; }
  y += 14;
  const room = H - 90 - y;
  const tall = ["area", "line", "columns"].includes(f.q.chart) ? room : undefined;
  const drawing = draw(model, W, tall);
  const k = Math.min(1, room / drawing.height);
  s += `<g transform="translate(0 ${y}) scale(${k})">${inner(drawing)}</g>`;
  return { w: W, h: H, s: s + signature(W, H - 62) };
}

function whole({ board, format, title }) {
  const W = 1180;
  const gap = 40;
  const unit = (W - gap * 11) / 12;
  const model = board.total.values[0];
  const total = format.value(model, board.headline.agg === "rows" ? 0 : board.columns[board.headline.col].unit);
  let s = say(0, 44, title, 52, "serif", 500);
  const size = Math.min(170, (W / textWidth(total, 100, 500, "Brygada")) * 96);
  let y = 70 + size * 0.8;
  s += say(-size * 0.03, y, total, size, "serif", 500);
  y += 42;
  s += say(0, y, board.headline.agg === "rows" ? format.t("agg.rows") : `${format.t(`agg.${board.headline.agg}`)} ${board.columns[board.headline.col].name}`, 16, "soft");
  const only = onlyLine(board, format);
  if (only) { y += 24; s += say(0, y, only, 16); }
  y += 36;
  const spans = compose(board.figures.map((f) => f.q.chart));
  let x = 0;
  let row = 0;
  let used = 0;
  board.figures.forEach((f, i) => {
    if (used + spans[i] > 12) { y += row + 46; x = 0; row = 0; used = 0; }
    const w = spans[i] * unit + (spans[i] - 1) * gap;
    const lines = wrap(plain(format, board.columns, f.q), 22, w, 3);
    let top = y + 34;
    s += `<line x1="${x}" x2="${x + w}" y1="${y}" y2="${y}" class="rule"/>`;
    for (const line of lines) { s += say(x, top, line, 22, "serif", 500); top += 25; }
    const drawing = draw(board.model(f), w);
    s += `<g transform="translate(${x} ${top})">${inner(drawing)}</g>`;
    row = Math.max(row, top - y + drawing.height);
    x += w + gap;
    used += spans[i];
  });
  y += row + 50;
  return { w: W, h: y + 62, s: s + signature(W, y) };
}

/** Renders a poster into a PNG. */
export async function poster(context, f) {
  const { w, h: tall, s } = f ? single(context, f) : whole(context);
  const colors = matchMedia("(prefers-color-scheme: dark)").matches ? NIGHT : DAY;
  const margin = 64;
  const scale = f ? 2.5 : Math.min(2, 12000 / (tall + margin * 2));
  const [W, H] = [w + margin * 2, tall + margin * 2];
  const chart = await (await fetch(new URL("../chart.css", import.meta.url))).text();
  const vars = Object.entries(colors).map(([k, v]) => `--${k}:${v}`).join(";");
  // Ids of clipping shapes and patterns are per drawing, and repeated patterns are the same.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>${await embeddedFonts()}svg{${vars}}text{font-family:Franklin,sans-serif;fill:var(--ink);font-variant-numeric:tabular-nums}.serif{font-family:Brygada,serif;letter-spacing:-.015em}.soft{fill:var(--soft)}.ink{fill:var(--ink)}.red{fill:var(--red)}.rule{stroke:var(--ink);stroke-width:1}${chart}</style><rect width="${W}" height="${H}" fill="${colors.paper}"/><g transform="translate(${margin} ${margin})">${s}</g></svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function posterMenu(panel, context, f) {
  const { format, title } = context;
  const t = (k, v) => format.t(k, v);
  panel.classList.add("wide");
  const frame = h("div", { class: "proof" });
  const status = h("p", { role: "status" }, t("export.making"));
  const actions = h("p", { class: "answers" });
  panel.append(h("h3", {}, f ? t("poster.one") : t("poster.all")), h("p", { class: "soft" }, t("poster.warn")), frame, status, actions);
  const closing = act(t("close"), () => panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  actions.append(closing);
  poster(context, f).then((blob) => {
    if (!panel.isConnected) return;
    const name = fileName(title, ".png");
    const url = URL.createObjectURL(blob);
    const img = h("img", { src: url, alt: f ? plain(format, context.board.columns, f.q) : title });
    img.addEventListener("load", () => URL.revokeObjectURL(url));
    frame.append(img);
    status.textContent = "";
    const file = new File([blob], name, { type: "image/png" });
    const first = act(t("poster.save"), () => save(blob, name));
    actions.prepend(first, navigator.canShare?.({ files: [file] }) ? act(t("poster.share"), () => navigator.share({ files: [file] }).catch(() => {})) : "");
    first.focus({ preventScroll: true });
  }, (error) => { console.error(error); status.textContent = t("export.failed"); });
  return closing;
}
