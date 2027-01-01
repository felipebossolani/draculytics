import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { xlsx } from "../node/helpers.mjs";
import { SALES, drop, totalOf, watch } from "./helpers.mjs";

const total = (p) => p.locator(".total");

test("Should_ShowColumnsAndFourCharts_When_AFileIsDropped", async ({ page }) => {
  const errors = watch(page);
  await drop(page, SALES);
  await expect(page.locator(".figures .fig svg")).toHaveCount(4);
  await expect(page.locator(".index tbody tr")).toHaveCount(4);
  await expect(total(page)).toHaveText(totalOf(() => true));
  expect(errors).toEqual([]);
});

test("Should_FilterEveryChart_When_ABarIsClicked", async ({ page }) => {
  await drop(page, SALES);
  await page.locator(".fig.bars g[role=button][aria-label^=Cluj]").first().click();
  await expect(total(page)).toHaveText(totalOf((i) => i % 3 === 0));
  await expect(page.locator(".filters")).toContainText("80 of 240 rows");
  // Months 1, 4, 7 and 10 are the only ones with Cluj, and the area has to agree.
  await page.locator(".fig.area").getByRole("button", { name: "Table" }).click();
  const cells = await page.locator(".fig.area tbody tr").evaluateAll((rows) => rows.map((r) => r.cells[2].textContent));
  expect(cells.map(Number)).toEqual([20, 0, 0, 20, 0, 0, 20, 0, 0, 20, 0, 0]);
  await page.getByRole("button", { name: "clear: city" }).click();
  await expect(total(page)).toHaveText(totalOf(() => true));
});

test("Should_FilterWithTheKeyboardOnly_When_NoMouseIsUsed", async ({ page }) => {
  await drop(page, SALES);
  const first = page.locator(".fig.bars g[tabindex='0']").first();
  await first.focus();
  await page.keyboard.press("ArrowDown");
  const name = (await page.evaluate(() => document.activeElement.getAttribute("aria-label"))).split(":")[0];
  await page.keyboard.press("Enter");
  await expect(page.locator(".filters")).toContainText(`city is ${name}`);
  await expect.poll(() => page.evaluate(() => document.activeElement.getAttribute("aria-label"))).toContain(name);
  await page.keyboard.press("Enter");
  await expect(page.locator(".filters")).toContainText("All 240 rows");
});

test("Should_AnswerAndPin_When_ASentenceIsBuilt", async ({ page }) => {
  await drop(page, SALES);
  await page.getByRole("button", { name: "Ask another question" }).click();
  const draft = page.locator(".draft");
  await draft.locator(".word").nth(0).click();
  await page.locator(".menu").getByRole("button", { name: "Median" }).click();
  await draft.getByRole("button", { name: "where …" }).click();
  await page.locator(".menu").getByRole("button", { name: /^city/ }).click();
  await page.locator(".menu label", { hasText: "Sibiu" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(draft.locator("h3")).toHaveText("Median of amount by city where city is Sibiu");
  await page.getByRole("button", { name: "Pin to the report" }).click();
  await expect(page.locator(".figures .fig")).toHaveCount(5);
  await expect(draft).toHaveCount(0);
  // The condition belongs to that figure and not to the report.
  await expect(total(page)).toHaveText(totalOf(() => true));
});

test("Should_AskAndThenObey_When_DatesCanBeReadTwoWays", async ({ page }) => {
  await drop(page, "when,v\n01/02/2024,1\n03/04/2024,2\n05/06/2024,3\n");
  await expect(page.getByRole("heading")).toContainText("01/02/2024");
  await page.getByRole("button", { name: "January 2, 2024" }).click();
  await expect(page.locator(".index tbody tr").first()).toContainText("Jan 2, 2024 to May 6, 2024");
});

test("Should_ListUnreadValues_When_SomeAreNotNumbers", async ({ page }) => {
  await drop(page, `k,amount\n${Array.from({ length: 30 }, (_, i) => `a${i % 3},${i === 7 ? "unknown" : i}`).join("\n")}\n`);
  await page.getByRole("button", { name: "1 not read" }).click();
  await expect(page.locator(".menu")).toContainText("Line 9");
  await expect(page.locator(".menu")).toContainText("unknown");
  await expect(total(page)).toHaveText("428");
});

test("Should_SayWhatHappened_When_TheFileIsNotATable", async ({ page }) => {
  await drop(page, "\x00\x01\x02\x00", "photo.png");
  await expect(page.getByRole("alert")).toContainText("We do not read this kind of file.");
});

test("Should_KeepFiltering_When_TheExportedPageIsOpenedOffline", async ({ page, browser }, info) => {
  await drop(page, SALES);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(page.locator(".menu")).toContainText("About");
  for (const [kind, rx] of [["With the data", "full"], ["Only summarized numbers", "summary"]]) {
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: `Save this file: ${kind}` }).click()]);
    await file.saveAs(info.outputPath(`${rx}.html`));
  }
  const context = await browser.newContext({ offline: true, viewport: { width: 1200, height: 900 } });
  const away = await context.newPage();
  const errors = watch(away);
  await away.goto(`file://${info.outputPath("full.html")}`);
  await away.locator(".fig.bars g[role=button][aria-label^=Cluj]").first().click();
  await expect(total(away)).toHaveText(totalOf((i) => i % 3 === 0));
  await away.goto(`file://${info.outputPath("summary.html")}`);
  await expect(total(away)).toHaveText(totalOf(() => true));
  await expect(away.locator(".plot [role=button]")).toHaveCount(0);
  expect(errors).toEqual([]);
  const summary = readFileSync(info.outputPath("summary.html"), "utf8");
  expect(summary).not.toContain('id="data"');
  await context.close();
});

test("Should_AskTheSameQuestions_When_ALinkIsOpened", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await drop(page, SALES);
  await page.locator(".fig.bars g[role=button][aria-label^=Cluj]").first().click();
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.locator(".notice")).toContainText("Link copied");
  const url = await page.evaluate(() => navigator.clipboard.readText());
  const says = Buffer.from(url.split("#q=")[1], "base64url").toString();
  expect(says).toContain("amount");
  expect(says).not.toMatch(/Cluj|Sibiu|2024/);
  const titles = await page.locator(".figures h3").allTextContents();
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.locator(".waiting")).toContainText("4 questions");
  await other.setInputFiles("#file", { name: "sales.csv", mimeType: "text/csv", buffer: Buffer.from(SALES) });
  await expect(other.locator(".figures h3")).toHaveText(titles);
});

test("Should_MakeAnImage_When_APosterIsAsked", async ({ page }) => {
  await drop(page, SALES);
  await page.getByRole("button", { name: "Poster" }).click();
  await expect(page.locator(".menu")).toContainText("The image shows the numbers and names of your data.");
  const image = page.locator(".proof img");
  await expect(image).toBeVisible({ timeout: 20000 });
  expect(await image.evaluate((i) => i.naturalWidth)).toBeGreaterThan(1500);
});

test("Should_SpeakEachLanguage_When_Asked", async ({ page }) => {
  await page.goto("./?lang=pt-BR");
  await expect(page.locator("h1")).toContainText("Solte aqui");
  await expect(page).toHaveTitle(/^Monte um dashboard/);
  await page.goto("./");
  await expect(page.locator("h1")).toContainText("Solte aqui");
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.locator("h1")).toContainText("Suelta aquí");
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("es");
});

test("Should_CountTotalsOnlyWhenTold_When_TheFileHasATotalRow", async ({ page }) => {
  await drop(page, "city,amount\nCluj,10\nBran,20\nDeva,30\nTotal,60\n");
  await expect(page.locator(".notes")).toContainText("1 total row left out (line 5).");
  await expect(total(page)).toHaveText("60");
  await page.getByRole("button", { name: "Count them" }).click();
  await expect(total(page)).toHaveText("120");
});

test("Should_SkipTheCoverAndOfferEverySheet_When_AWorkbookIsDropped", async ({ page }) => {
  const table = (k) => [["city", "amount"], ["Cluj", k], ["Bran", 2 * k], ["Deva", 3 * k]];
  await page.goto("./");
  await page.setInputFiles("#file", { name: "book.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from(xlsx([{ name: "Cover", rows: [["Annual report"]] }, { name: "North", rows: table(10.25) }, { name: "South", rows: table(100) }])) });
  await expect(total(page)).toHaveText("61.5");
  await page.locator(".sheets button").click();
  await page.locator(".menu").getByRole("button", { name: "South" }).click();
  await expect(total(page)).toHaveText("600");
});
