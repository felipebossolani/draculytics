import { test, expect } from "@playwright/test";
import { SALES, drop, totalOf } from "./helpers.mjs";

test("Should_FitAndFilterByTouch_When_TheScreenIs360Wide", async ({ page }) => {
  await drop(page, SALES);
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - 360);
  await expect(page.locator(".figures .fig svg")).toHaveCount(4);
  expect(await wide()).toBeLessThanOrEqual(0);
  await page.locator(".fig.bars g[role=button][aria-label^=Cluj]").first().tap();
  await expect(page.locator(".total")).toHaveText(totalOf((i) => i % 3 === 0));
  await page.locator(".figures .word").first().tap();
  await expect(page.locator(".menu")).toBeVisible();
  expect(await wide()).toBeLessThanOrEqual(0);
  for (const lang of ["pt-BR", "es"]) {
    await page.goto(`./?lang=${lang}`);
    await page.locator(".sample button").tap();
    await expect(page.locator(".figures .fig svg").first()).toBeVisible({ timeout: 40000 });
    expect(await wide()).toBeLessThanOrEqual(0);
  }
  await page.goto("./");
  expect(await wide()).toBeLessThanOrEqual(0);
});
