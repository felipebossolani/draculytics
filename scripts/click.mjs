// Measures the whole click in a browser, with one million rows: from the click to the first frame
// in which another chart has changed. Needs dist/ served by scripts/serve.mjs.
import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://127.0.0.1:4176/draculytics/");
await page.locator(".sample button").click();
await page.waitForSelector(".fig svg", { timeout: 60000 });
await page.waitForTimeout(1000);
const times = [];
for (let i = 0; i < 14; i++) {
  times.push(await page.evaluate((n) => new Promise((done) => {
    const now = () => document.querySelector(".fig.area svg").outerHTML;
    const was = now();
    const start = performance.now();
    const look = () => (now() !== was ? done(performance.now() - start) : requestAnimationFrame(look));
    document.querySelectorAll(".fig.bars g[role=button]")[n].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    requestAnimationFrame(look);
  }), i % 13));
  await page.waitForTimeout(600);
}
await browser.close();
times.sort((a, b) => a - b);
console.log(JSON.stringify({ rows: 1000000, clickToRedrawMedian: Math.round(times[7]), worst: Math.round(times.at(-1)) }));
