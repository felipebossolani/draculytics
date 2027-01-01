import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { drop, watch } from "./helpers.mjs";

const SECRET = "CONFIDENTIAL-1476";

test("Should_SendNothing_When_AFileIsReadFilteredExportedAndShared", async ({ page, context }) => {
  const sent = [];
  context.on("request", (r) => sent.push({ url: r.url(), method: r.method(), body: r.postData() }));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await drop(page, `name,amount\n${Array.from({ length: 50 }, (_, i) => `${SECRET}-${i % 4},${i}`).join("\n")}\n`, `${SECRET}.csv`);
  await page.locator(".fig.bars g[role=button]").first().click();
  await page.getByRole("button", { name: "Copy link" }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /With the data/ }).click()]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Poster" }).click();
  await expect(page.locator(".proof img")).toBeVisible({ timeout: 20000 });
  expect(sent.length).toBeGreaterThan(5);
  for (const r of sent) {
    if (r.url.startsWith("blob:") || r.url.startsWith("data:")) continue;
    expect(new URL(r.url).host).toBe("127.0.0.1:4177");
    expect(r.method).toBe("GET");
    expect(r.body).toBeNull();
    expect(decodeURIComponent(r.url)).not.toContain(SECRET);
    expect(new URL(r.url).search).toBe("");
  }
  expect(await context.cookies()).toEqual([]);
});

test("Should_BlockTheRequest_When_SomethingTriesToReachAnotherSite", async ({ page }) => {
  let reached = false;
  const other = createServer((_, res) => { reached = true; res.end(); });
  await new Promise((done) => other.listen(0, "127.0.0.1", done));
  await page.goto("./");
  const url = `http://127.0.0.1:${other.address().port}/`;
  const failed = await page.evaluate(async (u) => {
    const tries = [fetch(u, { mode: "no-cors" }).then(() => false, () => true), new Promise((done) => { const i = new Image(); i.onload = () => done(false); i.onerror = () => done(true); i.src = `${u}x.png`; })];
    return Promise.all(tries);
  }, url);
  expect(failed).toEqual([true, true]);
  expect(reached).toBe(false);
  other.close();
});

test("Should_ShowMarkupAsText_When_AFileCarriesScripts", async ({ page }) => {
  const errors = watch(page);
  const evil = '<img src=x onerror=alert(1)><script>alert(2)</script>';
  await drop(page, `"${evil}",v\n${Array.from({ length: 20 }, (_, i) => `"${evil}${i % 3}",${i}`).join("\n")}\n`);
  await expect(page.locator(".fig.bars svg").first()).toContainText("<img src=x");
  await expect(page.locator("#page img, #page script")).toHaveCount(0);
  expect(errors).toEqual([]);
});
