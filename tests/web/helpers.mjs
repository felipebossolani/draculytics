import { expect } from "@playwright/test";

export const SALES = `city;day;amount;note
${Array.from({ length: 240 }, (_, i) => `${["Cluj", "Brașov", "Sibiu"][i % 3]};${String((i % 28) + 1).padStart(2, "0")}/${String((i % 12) + 1).padStart(2, "0")}/2024;${(i % 9) * 10 + 1},50;n${i % 7}`).join("\n")}
`;

/** The same total, worked out by hand. */
export const totalOf = (keep) => {
  let cents = 0;
  for (let i = 0; i < 240; i++) if (keep(i)) cents += ((i % 9) * 10 + 1) * 100 + 50;
  return (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 1 });
};

/** Collects errors of the page, so that a test can say there were none. */
export function watch(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

export async function drop(page, text, name = "sales.csv") {
  await page.goto("./");
  await expect(page.locator(".hanging svg")).toBeVisible();
  await page.setInputFiles("#file", { name, mimeType: "text/csv", buffer: Buffer.from(text) });
}
