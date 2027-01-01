// Takes the three pictures of each README. Needs dist/ served by scripts/serve.mjs.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../media/", import.meta.url));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
await Promise.all(["en", "pt-BR", "es"].map(async (lang) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, locale: lang, reducedMotion: "reduce" })).newPage();
  const shot = (name) => page.screenshot({ path: `${out}${name}-${lang}.png` });
  await page.goto("http://127.0.0.1:4176/draculytics/");
  await page.waitForSelector(".hanging svg");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await shot("front");
  await page.locator(".sample button").click();
  await page.waitForSelector(".fig svg", { timeout: 60000 });
  await page.waitForTimeout(500);
  await shot("report");
  await page.locator(".fig.bars g[role=button]").nth(1).click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => scrollTo(0, document.querySelector(".fig.bars").getBoundingClientRect().top + scrollY - 86));
  await page.mouse.move(5, 5);
  await page.waitForTimeout(300);
  await shot("filter");
}));
await browser.close();
