import { defineConfig, devices } from "@playwright/test";
import fs from "node:fs";

const cachedChrome =
  "/home/rakshit-737/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const launchOptions = fs.existsSync(cachedChrome)
  ? { executablePath: cachedChrome }
  : undefined;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
    launchOptions,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "pnpm exec next start -p 3100 -H 127.0.0.1",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: true,
    timeout: 60000,
    env: {
      DATABASE_URL: "file:./data/googol-e2e.db",
      SESSION_SECRET: "googol-local-dev-secret-change-me-in-prod-1234567890",
      ADMIN_REVIEW_TOKEN: "googol-admin-dev-token",
      ENABLE_LIVE_WIKIDATA: "false",
    },
  },
});
