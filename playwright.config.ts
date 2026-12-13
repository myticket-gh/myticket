import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  // Real Turnstile widgets run in playwright.turnstile.config.ts, with Cloudflare's public test keys.
  testIgnore: "**/turnstile.spec.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? "line" : "list",
  timeout: 30_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "webkit-iphone",
      use: { ...devices["iPhone 13"] },
    },
  ],
  webServer: [
    {
      command: `env -u SUPABASE_SERVICE_ROLE_KEY -u MYTICKET_PAYSTACK_SECRET_KEY -u TURNSTILE_SECRET_KEY npx next start -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon-key",
        SUPABASE_SERVICE_ROLE_KEY: "",
        MYTICKET_PAYSTACK_SECRET_KEY: "",
        TURNSTILE_SECRET_KEY: "",
        ENVIRONMENT: "local",
        ADMIN_ALLOWLIST_EMAILS: "owner@example.com",
        DATABASE_URL: "postgresql://postgres@127.0.0.1:5432/myticket_e2e",
        GATE_SYNC_KEY: "local-gate-proof-key-01",
      },
    },
    {
      command: "node scripts/e2e-public-event-mock.mjs",
      url: "http://127.0.0.1:54321/health",
      reuseExistingServer: false,
      timeout: 15_000,
    },
    {
      command: "node scripts/e2e-remote-event-server.mjs",
      url: "http://127.0.0.1:3101/api/health",
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon-key",
        SUPABASE_SERVICE_ROLE_KEY: "",
        MYTICKET_PAYSTACK_SECRET_KEY: "",
        TURNSTILE_SECRET_KEY: "",
        APP_ENV: "staging",
        ENVIRONMENT: "staging",
        ADMIN_ALLOWLIST_EMAILS: "owner@example.com",
        DATABASE_URL: "postgresql://postgres@127.0.0.1:5432/myticket_e2e",
        GATE_SYNC_KEY: "local-gate-proof-key-01",
      },
    },
  ],
});