import { defineConfig, devices } from "@playwright/test";

const channel = process.env.CI ? undefined : "chrome";
export default defineConfig({
  testDir: "tests/web",
  timeout: 60000,
  workers: 4,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4177/draculytics/", locale: "en-US", timezoneId: "America/Sao_Paulo", channel },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } }, testIgnore: /phone/ },
    // The same page on the two other engines: reading, filtering and the exported file.
    ...(process.env.CI ? ["firefox", "webkit"] : []).map((browserName) => ({ name: browserName, use: { browserName, viewport: { width: 1440, height: 900 } }, testMatch: /report/, grep: /AFileIsDropped|ABarIsClicked|NoMouseIsUsed|ASentenceIsBuilt|AWorkbookIsDropped|APosterIsAsked/ })),
    { name: "phone", use: { ...devices["Pixel 7"], channel, viewport: { width: 360, height: 740 }, locale: "en-US" }, testMatch: /phone/ },
  ],
  webServer: { command: "node scripts/serve.mjs", env: { PORT: "4177" }, url: "http://127.0.0.1:4177/draculytics/", reuseExistingServer: !process.env.CI },
});
