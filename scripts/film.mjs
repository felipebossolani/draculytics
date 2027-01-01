// Films the launch video one frame at a time, with the page's clock turned by hand: the motion is
// exact even on a busy machine. Needs ffmpeg, and dist/ served by scripts/serve.mjs.
// node scripts/film.mjs <folder for frames and video>
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const out = resolve(process.argv[2] ?? "media");
const frames = join(out, "frames");
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });
const FPS = 60;
const site = "http://127.0.0.1:4176/draculytics/";
const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
const context = await browser.newContext({ viewport: { width: 1760, height: 990 }, deviceScaleFactor: 1920 / 1760, locale: "en-US", colorScheme: "light", bypassCSP: true });
const page = await context.newPage();
await page.clock.install();
await page.goto(site);

const list = [];
let n = 0;
let at = { x: 1500, y: 900 };
const arrow = () => page.evaluate(({ x, y }) => {
  let c = document.querySelector("#cursor");
  if (!c) {
    c = document.createElement("div");
    c.id = "cursor";
    c.innerHTML = '<svg width="34" height="44" viewBox="0 0 17 22"><path d="M1 1v16l4-3.6 2.7 6.3 2.9-1.2L8 12.300h5.600z" fill="#17130F" stroke="#F4EDDD" stroke-width="1.300"/></svg>';
    c.setAttribute("style", "position:fixed;left:0;top:0;z-index:99;pointer-events:none");
    document.documentElement.append(c);
  }
  c.style.transform = `translate(${x}px,${y}px)`;
}, at);
/** Takes one picture and shows it for some seconds. */
const shoot = async (seconds = 1 / FPS) => {
  const file = join(frames, `${String(n++).padStart(4, "0")}.png`);
  await page.screenshot({ path: file });
  list.push([file, seconds]);
};
const glide = async (x, y, seconds) => {
  const from = at;
  const steps = Math.round(seconds * FPS);
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const k = u * u * (3 - 2 * u);
    at = { x: from.x + (x - from.x) * k, y: from.y + (y - from.y) * k };
    await arrow();
    await shoot();
  }
};
const middle = async (target) => { const b = await target.boundingBox(); return [b.x + Math.min(b.width / 2, 260), b.y + b.height / 2]; };
/** Clicks what filters, and follows the liquid until it rests. */
const pour = async (target) => {
  const was = await page.locator(".filters").textContent();
  await target.dispatchEvent("click");
  await page.waitForFunction((t) => document.querySelector(".filters").textContent !== t, was, { polling: 50 }).catch(() => {});
  for (let i = 0; i < 25; i++) { await page.clock.runFor(1000 / FPS); await shoot(); }
};

await page.clock.pauseAt(new Date(Date.now() + 5000));
await page.locator(".sample button").click();
const ready = async () => { for (let i = 0; i < 600; i++) { await page.clock.runFor(100); if (await page.locator(".figures .fig svg").count() >= 4) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error("the sample did not open"); };
await ready();
await page.clock.runFor(1500);
// The strip of filters on top, and under it two rows of the report.
await page.evaluate(() => scrollTo(0, document.querySelector(".filters").offsetTop + 42));
await page.addStyleTag({ content: ".read{visibility:hidden}::-webkit-scrollbar{display:none}" });
await page.clock.runFor(200);
const village = page.locator(".fig.bars g[role=button][aria-label^=Bra]").first();
const moon = page.locator(".fig.columns g[role=button]").nth(14);
const [vx, vy] = await middle(village);
at = { x: vx + 380, y: vy + 60 };
await arrow();
await shoot(0.35);
await glide(vx, vy, 0.5);
await pour(village);
await shoot(1.3);
const [mx, my] = await middle(moon);
await glide(mx, Math.min(my, 920), 0.6);
await pour(moon);
await shoot(1.2);
await pour(page.locator(".filters button", { hasText: "clear" }).first());
await pour(page.locator(".filters button", { hasText: "clear" }).first());
await shoot(0.5);

// Where it starts: one page, one file, one bite.
await page.goto(site);
await page.waitForSelector(".hanging svg");
await page.evaluate(() => document.fonts.ready);
await page.clock.runFor(200);
at = { x: 1250, y: 820 };
const link = page.locator(".sample button");
const [lx, ly] = await middle(link);
await arrow();
await shoot(1.3);
await glide(lx, ly, 0.5);
await link.dispatchEvent("click");
await page.waitForSelector(".bite");
for (let i = 0; i < 36; i++) {
  // The bite is a style animation: it is set by hand too.
  await page.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), (i * 1000) / FPS);
  await shoot();
}
await shoot(0.4);
await ready();
await page.clock.runFor(1500);
await page.evaluate(() => scrollTo(0, 0));
await arrow();
await shoot(1.6);

// One question, written by clicking.
await page.getByRole("button", { name: "Ask another question" }).click();
const settle = async () => { for (let i = 0; i < 12; i++) { await page.clock.runFor(60); await new Promise((r) => setTimeout(r, 40)); } };
await page.waitForSelector(".draft svg");
await settle();
await page.evaluate(() => scrollTo(0, document.querySelector(".filters").offsetTop - 6));
const word = page.locator(".draft .word").nth(2);
at = { x: 950, y: 520 };
const [wx, wy] = await middle(word);
await glide(wx, wy + 10, 0.4);
await word.click();
await settle();
await shoot(0.8);
await page.locator(".menu").getByRole("button", { name: "blood_type" }).click();
await settle();
await shoot(1.3);
await page.evaluate(() => scrollTo(0, 0));
const save = page.getByRole("button", { name: "Export", exact: true });
const [ex, ey] = await middle(save);
await save.click();
await page.waitForFunction(() => /MB/.test(document.querySelector(".menu")?.textContent ?? ""), null, { polling: 100, timeout: 60000 });
await settle();
at = { x: ex, y: ey };
await arrow();
await shoot(1.7);

// The end.
await page.setContent(`<!DOCTYPE html><base href="${site}"><link rel="stylesheet" href="${site}fonts.css"><style>body{margin:0;height:990px;background:#000;color:#E9E0CD;font-family:Brygada;display:flex;flex-direction:column;justify-content:center;padding:0 166px}div{display:flex;align-items:center;gap:46px;font-size:125px;font-weight:600;letter-spacing:-.01em}p{font-size:43px;margin:58px 0 0}small{font:25px Franklin;color:#9C927F;margin-top:30px}</style><body><div><svg width="192" height="192" viewBox="0 0 64 64" fill="#D22B38"><path d="M3.250 9h8.500v15h-8.500zM14.750 9H24.750V29C24.750 39.500 23.450 48 20.850 55.500C17.150 48.500 14.750 39 14.750 27ZM27.750 9h8.500v21h-8.500zM49.250 9H39.250V29C39.250 39.500 40.550 48 43.150 55.500C46.850 48.500 49.250 39 49.250 27ZM52.250 9h8.500v15h-8.500z"/></svg>Draculytics</div><p>Make a dashboard from a spreadsheet without uploading it.</p><small>felipebossolani.github.io/draculytics</small>`);
await page.evaluate(() => Promise.all([document.fonts.load("600 150px Brygada"), document.fonts.load("52px Brygada"), document.fonts.load("30px Franklin")]));
await shoot(2.6);
await browser.close();

const total = list.reduce((s, [, t]) => s + t, 0);
writeFileSync(join(out, "frames.txt"), `${list.map(([f, t]) => `file '${f}'\nduration ${t.toFixed(5)}`).join("\n")}\nfile '${list.at(-1)[0]}'\n`);
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", join(out, "frames.txt"), "-vf", `fps=${FPS},format=yuv420p`, "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-threads", "4", "-movflags", "+faststart", "-t", total.toFixed(2), join(out, "draculytics.mp4")]);
console.log(`${total.toFixed(1)} s, ${list.length} pictures, ${join(out, "draculytics.mp4")}`);
