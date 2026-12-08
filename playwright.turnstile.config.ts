import { defineConfig, devices } from "@playwright/test";

const PORT = 3101;

/** Public Cloudflare Turnstile test keys. Not production defaults. */
const PASS_SITE = "1x00000000000000000000AA";
const PASS_SECRET = "1x0000000000000000000000000000000AA";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "turnstile.spec.ts",
  timeout: 45_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: `env -u SUPABASE_SERVICE_ROLE_KEY -u MYTICKET_PAYSTACK_SECRET_KEY npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "",
      MYTICKET_PAYSTACK_SECRET_KEY: "",
      TURNSTILE_SITE_KEY: PASS_SITE,
      TURNSTILE_SECRET_KEY: PASS_SECRET,
      ENVIRONMENT: "local",
      ADMIN_ALLOWLIST_EMAILS: "owner@example.com",
    },
  },
});
