import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command:
      'rm -rf .data/e2e-pgdata && PORT=3100 HOSTNAME=127.0.0.1 SWARNABHUMI_BACKEND_MODE=local-pg SWARNABHUMI_PGDATA_DIR=.data/e2e-pgdata BREVO_SMTP_USER="" BREVO_SMTP_PASS="" BREVO_SENDER_EMAIL="" npx next start -p 3100 -H 127.0.0.1',
    url: "http://127.0.0.1:3100/api/health",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
