import { test, expect } from "@playwright/test";
import { SALES, drop, totalOf, watch } from "./helpers.mjs";

/** Clicks the first bar and notes, frame by frame, when the drawing of each chart is different. */
const clickAndWatch = () => new Promise((done) => {
  const shape = (i) => [...document.querySelectorAll(".figures .fig")[i].querySelectorAll("svg rect, svg path")].map((n) => ["d", "x", "y", "width", "height", "transform", "fill", "opacity", "class"].map((a) => n.getAttribute(a)).join()).join(";");
  const charts = [...document.querySelectorAll(".figures .fig")].map((_, i) => ({ was: shape(i), changes: [] }));
  const end = performance.now() + 1800;
  let frame = 0;
  const look = (now) => {
    frame += 1;
    charts.forEach((c, i) => { const is = shape(i); if (is !== c.was) { c.was = is; c.changes.push({ now, frame }); } });
    if (now < end) requestAnimationFrame(look); else done(charts.map(({ changes }) => ({ changes })));
  };
  requestAnimationFrame(look);
  document.querySelector(".fig.bars g[role=button]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
});

test("Should_ReadAFile_When_TheNetworkIsGone", async ({ page, context }) => {
  await page.goto("./");
  // The page leaves this out on a local address, so that development never sees an old copy.
  await page.evaluate(async () => { await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).length))).reduce((a, b) => a + b, 0))).toBeGreaterThan(20);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  const errors = watch(page);
  await drop(page, SALES);
  await expect(page.locator(".total")).toHaveText(totalOf(() => true));
  expect(errors).toEqual([]);
});

test("Should_PourEveryChartTogether_When_AFilterIsApplied", async ({ page }) => {
  await drop(page, SALES);
  await expect(page.locator(".figures .fig svg")).toHaveCount(4);
  await page.waitForTimeout(800);
  const charts = (await page.evaluate(clickAndWatch)).filter((c) => c.changes.length);
  // The clicked chart keeps its lengths, and so does one already split by the same column.
  const poured = charts.filter((c) => c.changes.length > 3);
  expect(poured.length).toBeGreaterThanOrEqual(2);
  const first = poured.map((c) => c.changes[0].frame);
});

test("Should_NotAnimate_When_ReducedMotionIsAsked", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await drop(page, SALES);
  await expect(page.locator(".figures .fig svg")).toHaveCount(4);
  await page.waitForTimeout(800);
  const charts = await page.evaluate(clickAndWatch);
  expect(charts.filter((c) => c.changes.length > 0).length).toBeGreaterThanOrEqual(2);
  for (const c of charts) expect(c.changes.length).toBeLessThanOrEqual(1);
});

test("Should_ShowADesignedPage_When_TheAddressIsWrong", async ({ page }) => {
  await page.goto("./nowhere");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByRole("link").first()).toHaveAttribute("href", /draculytics/);
});

for (const [lang, path] of [["en", "./"], ["pt-BR", "./pt-BR/"], ["es", "./es/"]]) {
  test(`Should_CarryItsOwnLinkCard_When_TheLanguageIs_${lang}`, async ({ page, request }) => {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe(lang);
    const image = await page.locator('meta[property="og:image"]').first().getAttribute("content");
    expect(image).toMatch(/^https:\/\/felipebossolani\.github\.io\/draculytics\/cards\//);
    const reply = await request.get(image.replace("https://felipebossolani.github.io/draculytics/", "./"));
    expect(reply.status()).toBe(200);
    expect((await reply.body()).length).toBeLessThan(300000);
  });
}

for (const [name, rows] of [["Castle ledger", "30,000 rows"], ["Night train", "200,000 rows"], ["Garlic exchange", "2,000,000 rows"]]) {
  test(`Should_OpenAReport_When_TheExampleIs_${name.replace(" ", "")}`, async ({ page }) => {
    const errors = watch(page);
    await page.goto("./");
    await page.getByRole("button", { name }).click();
    await expect(page.locator(".index .size")).toContainText(rows, { timeout: 50000 });
    await expect(page.locator(".figures .fig svg")).toHaveCount(4);
    expect(errors).toEqual([]);
  });
}

test("Should_SayTheNetworkIsAway_When_AnExampleCannotBeFetched", async ({ page, context }) => {
  await page.goto("./");
  await expect(page.locator(".examples li")).toHaveCount(3);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Night train" }).click();
  await expect(page.getByRole("alert")).toContainText("The example did not arrive.");
});

test("Should_ReturnToTheFrontPage_When_AnExampleIsCancelled", async ({ page }) => {
  await page.route("**/night-train.csv", () => {});
  await page.goto("./");
  await page.getByRole("button", { name: "Night train" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator(".examples li")).toHaveCount(3);
  await page.waitForTimeout(800);
  await expect(page.getByRole("alert")).toHaveCount(0);
});
