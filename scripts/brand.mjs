// Draws every brand file, icon and card from one definition of the symbol. Needs Chrome and dist/.
// node scripts/brand.mjs
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { SHAPES } from "../web/src/logo.js";
import { NIGHTS } from "../web/src/front-data.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const at = (p) => join(root, p);
for (const d of ["brand", "web/icons", "web/cards"]) mkdirSync(at(d), { recursive: true });
const D = SHAPES.join("");
const SMALL = "M0 2h2v4H0zM3 2h3v7L5 14H4.4L3 9zM7 2h2v5H7zM10 2h3v7l-1.4 5H11l-1-5zM14 2h2v4h-2z";
const DAY = { paper: "#F4EDDD", ink: "#17130F", soft: "#6B6153", red: "#A3121F" };
const NIGHT = { paper: "#000000", ink: "#E9E0CD", soft: "#9C927F", red: "#D22B38" };
const words = (l) => JSON.parse(readFileSync(at(`web/i18n/${l}.json`), "utf8"));
const number = (n, l) => new Intl.NumberFormat(l).format(n);

const font = (f) => `data:font/woff2;base64,${readFileSync(at(`web/fonts/${f}.woff2`)).toString("base64")}`;
const FONTS = `@font-face{font-family:Brygada;src:url(${font("brygada-1918-latin-wght-normal")});font-weight:400 700}@font-face{font-family:Franklin;src:url(${font("libre-franklin-latin-wght-normal")});font-weight:100 900}`;

const browser = await chromium.launch({ channel: process.env.CHROME ?? "chrome" });
const page = await browser.newPage();

async function shoot(path, w, h, body, { css = "", type = "png", clear = false } = {}) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<!DOCTYPE html><style>${FONTS}*{margin:0;box-sizing:border-box}body{width:${w}px;height:${h}px;overflow:hidden;position:relative;-webkit-font-smoothing:antialiased}${css}</style>${body}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: at(path), type, omitBackground: clear });
}

const svg = (box, inner, title = "Draculytics") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" role="img" aria-label="${title}">${inner}</svg>\n`;
const save = (p, s) => writeFileSync(at(p), s);

// Symbol --------------------------------------------------------------------------------------------
save("brand/symbol.svg", svg("0 0 64 64", `<path fill="${DAY.red}" d="${D}"/>`));
save("brand/symbol-dark.svg", svg("0 0 64 64", `<path fill="${NIGHT.red}" d="${D}"/>`));
save("brand/symbol-mono.svg", svg("0 0 64 64", `<path fill="currentColor" d="${D}"/>`));
save("brand/symbol-16.svg", svg("0 0 16 16", `<path fill="${DAY.red}" d="${SMALL}"/>`));

// The word, as outlines: no font is needed to show it. Chrome writes the shapes of the letters to PDF,
// so the outlines are read with fontTools from the same font file.
const { execFileSync } = await import("node:child_process");
const word = JSON.parse(execFileSync(process.env.PYTHON ?? "python3", [at("scripts/outline.py"), at("web/fonts/brygada-1918-latin-wght-normal.woff2"), "Draculytics", "600"], { encoding: "utf8" }));
const k = 40 / word.units;
const wide = Math.ceil(word.width * k);
const letters = (color, x, y) => `<path transform="translate(${x} ${y}) scale(${k.toFixed(6)} ${(-k).toFixed(6)})" fill="${color}" d="${word.d}"/>`;
for (const [name, red, ink] of [["", DAY.red, DAY.ink], ["-dark", NIGHT.red, NIGHT.ink], ["-mono", "currentColor", "currentColor"]]) {
  save(`brand/wordmark${name}.svg`, svg(`0 0 ${wide} 44`, letters(ink, 0, 32)));
  save(`brand/lockup${name}.svg`, svg(`0 0 ${64 + wide} 48`, `<path transform="translate(-2 .5) scale(.75)" fill="${red}" d="${D}"/>${letters(ink, 60, 35)}`));
}

// Icons ---------------------------------------------------------------------------------------------
save("web/icons/favicon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><style>path{fill:${DAY.red}}@media(prefers-color-scheme:dark){path{fill:#E8414D}}</style><path d="${SMALL}"/></svg>\n`);
const mark = (size, color, d = D, box = 64) => `<svg style="position:absolute;inset:0;margin:auto" width="${size}" height="${size}" viewBox="0 0 ${box} ${box}"><path fill="${color}" d="${d}"/></svg>`;
await shoot("web/icons/favicon-32.png", 32, 32, mark(32, "#C01F2C", SMALL, 16), { clear: true });
const solid = `body{background:${DAY.paper}}`;
await shoot("web/icons/apple-touch-icon.png", 180, 180, mark(132, DAY.red), { css: solid });
await shoot("web/icons/icon-192.png", 192, 192, mark(148, DAY.red), { css: solid });
await shoot("web/icons/icon-512.png", 512, 512, mark(396, DAY.red), { css: solid });
await shoot("web/icons/maskable-512.png", 512, 512, mark(290, DAY.red), { css: solid });
save("web/manifest.webmanifest", `${JSON.stringify({
  name: "Draculytics", short_name: "Draculytics", description: words("en").description, start_url: "./", scope: "./", display: "standalone",
  background_color: DAY.paper, theme_color: DAY.paper,
  icons: [{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
}, null, 2)}\n`);

// Cards ---------------------------------------------------------------------------------------------
/** The hanging chart, as on the front page. */
function hanging(w, tall, margin, gap, c) {
  const bw = (w - 2 * margin - 29 * gap) / 30;
  const most = Math.max(...NIGHTS);
  const typical = [...NIGHTS].sort((a, b) => a - b)[15];
  const x = (i) => margin + i * (bw + gap);
  return { x, bw, svg: `<svg style="position:absolute;left:0;top:0" width="${w}" height="${tall}">${NIGHTS.map((v, i) => `<rect x="${x(i).toFixed(1)}" width="${bw.toFixed(1)}" height="${((v * tall) / most).toFixed(1)}" fill="${v > typical * 1.4 ? c.red : c.ink}"/>`).join("")}</svg>` };
}
const lock = (size, c) => `<div style="display:flex;align-items:center;gap:${size * 0.36}px;font:600 ${size * 0.68}px/1 Brygada;color:${c.ink}"><svg width="${size}" height="${size}" viewBox="0 0 64 64"><path fill="${c.red}" d="${D}"/></svg>Draculytics</div>`;

const LINES = { en: ["Make a dashboard<br>from a spreadsheet", "without uploading it."], "pt-BR": ["Monte um dashboard<br>com a sua planilha", "sem enviar o arquivo."], es: ["Haz un dashboard<br>con tu hoja de cálculo", "sin subirla a ningún sitio."] };
for (const l of Object.keys(LINES)) {
  const c = DAY;
  const w = words(l);
  const g = hanging(1200, 560, 48, 7, c);
  const css = `body{background:${c.paper};color:${c.ink}}h1{font:500 58px/1.02 Brygada;letter-spacing:-.018em}.s{color:${c.soft};font:400 20px/1.3 Franklin}`;
  const big = (x, y) => `<div style="position:absolute;left:${x}px;top:${y}px"><div style="font:500 76px/.8 Brygada;letter-spacing:-.03em">${number(Math.round(Math.max(...NIGHTS)), l)}</div><div class="s" style="margin-top:14px">${w["front.peak"]}<br>${w["front.peakWhen"]}</div></div>`;
  await shoot(`web/cards/card-${l}.png`, 1200, 630, `${g.svg}<div style="position:absolute;left:48px;top:232px">${lock(46, c)}</div><h1 style="position:absolute;left:48px;top:322px;width:520px;font-size:${l === "en" ? 50 : 45}px">${LINES[l].join("<br>")}</h1>${big(g.x(17) + 8, 438)}<div class="s" style="position:absolute;right:48px;bottom:44px;text-align:right">felipebossolani.github.io<br>/draculytics</div>`, { css });
  // Square: what WhatsApp shows when it crops is the logo, the fangs and the line.
  const s = hanging(1080, 560, 48, 6, c);
  await shoot(`web/cards/square-${l}.png`, 1080, 1080, `${s.svg}<div style="position:absolute;left:${s.x(17) + 8}px;top:430px"><div style="font:500 92px/.8 Brygada;letter-spacing:-.03em">${number(Math.round(Math.max(...NIGHTS)), l)}</div><div class="s" style="margin-top:16px;font-size:24px">${w["front.peak"]}<br>${w["front.peakWhen"]}</div></div><div style="position:absolute;left:48px;top:640px">${lock(62, c)}</div><h1 style="position:absolute;left:48px;right:48px;top:752px;font-size:${l === "es" ? 78 : 82}px">${LINES[l].join("<br>")}</h1>`, { css });
}

// GitHub --------------------------------------------------------------------------------------------
{
  const c = NIGHT;
  const g = hanging(1280, 570, 56, 8, c);
  await shoot("brand/social-preview.png", 1280, 640, `${g.svg}<div style="position:absolute;left:56px;top:244px">${lock(54, c)}</div><div style="position:absolute;left:56px;top:340px;font:500 52px/1.03 Brygada;letter-spacing:-.018em;color:${c.ink}">${LINES.en.join("<br>")}</div><div style="position:absolute;left:${g.x(17) + 8}px;top:440px;color:${c.ink}"><div style="font:500 82px/.8 Brygada;letter-spacing:-.03em">${Math.round(Math.max(...NIGHTS))}</div><div style="margin-top:14px;font:400 20px/1.3 Franklin;color:${c.soft}">donations a night<br>at full moon</div></div>`, { css: `body{background:${c.paper}}` });
}
for (const [name, c] of [["light", DAY], ["dark", NIGHT]]) {
  const g = hanging(1600, 430, 64, 11, c);
  await shoot(`brand/header-${name}.png`, 1600, 460, `${g.svg}<div style="position:absolute;left:64px;top:258px">${lock(104, c)}</div>`, { css: `body{background:${c.paper}}` });
}
await browser.close();
for (const f of ["web/cards/card-en.png", "web/cards/card-pt-BR.png", "web/cards/card-es.png"]) {
  const kb = statSync(at(f)).size / 1024;
  console.log(f, `${kb.toFixed(0)} KB`);
  if (kb >= 300) throw new Error(`${f} is over 300 KB`);
}
