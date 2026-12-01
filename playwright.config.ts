import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
const apiBaseURL = process.env.E2E_API_URL ?? "http://127.0.0.1:5000/api/v1";
const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://supportpilot:supportpilot_dev@127.0.0.1:5432/supportpilot";

const serverEnv: Record<string, string> = {
  NODE_ENV: "development",
  PORT: "5000",
  DATABASE_URL: databaseUrl,
  JWT_ACCESS_SECRET:
    process.env.JWT_ACCESS_SECRET ??
    "e2e-access-secret-do-not-use-outside-local-tests-2026",
  JWT_REFRESH_SECRET:
    process.env.JWT_REFRESH_SECRET ??
    "e2e-refresh-secret-do-not-use-outside-local-tests-2026",
  PUBLIC_APP_URL: baseURL,
  CORS_ORIGINS: baseURL,
  STORAGE_DRIVER: "local",
  ATTACHMENT_STORAGE_PATH: "private-uploads",
  AI_PROVIDER: "mock",
  MALWARE_SCANNER_DRIVER: "noop",
  ENABLE_ASYNC_NOTIFICATIONS: "false",
};

if (process.env.REDIS_URL) {
  serverEnv.REDIS_URL = process.env.REDIS_URL;
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 90_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "pnpm --filter server dev",
      url: `${apiBaseURL}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: serverEnv,
    },
    {
      command: "pnpm --filter client dev",
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { NEXT_PUBLIC_API_URL: apiBaseURL },
    },
  ],
});
