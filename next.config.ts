import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { NextConfig } from "next";

import { parseJsonc, stagingWorkersBuildSiteKey, turnstileTestKeyProblems } from "./src/lib/turnstile/staging-keys";

const wrangler = parseJsonc(readFileSync(join(process.cwd(), "wrangler.jsonc"), "utf8"));
const turnstileProblems = turnstileTestKeyProblems(wrangler);
if (turnstileProblems.length > 0) {
  throw new Error(`Turnstile test keys are staging-only: ${turnstileProblems.join(", ")}`);
}
const stagingSiteKey = stagingWorkersBuildSiteKey({
  workersCi: process.env.WORKERS_CI,
  cloudflareEnv: process.env.CLOUDFLARE_ENV,
  workersCiBranch: process.env.WORKERS_CI_BRANCH,
  config: wrangler,
  alreadySet: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
});

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    // Common mistyped or guessed URLs land on the real screen instead of a 404.
    return [
      { source: "/auth/sign-up", destination: "/auth/sign-in", permanent: false },
      { source: "/account", destination: "/account/settings", permanent: false },
      { source: "/account/profile", destination: "/account/settings", permanent: false },
      { source: "/profile", destination: "/account/settings", permanent: false },
      { source: "/saved", destination: "/account/saved", permanent: false },
      { source: "/my-tickets", destination: "/tickets", permanent: false },
      { source: "/scan", destination: "/gate-scanner", permanent: false },
      { source: "/scanner", destination: "/gate-scanner", permanent: false },
      { source: "/check-in", destination: "/gate-scanner", permanent: false },
      { source: "/sell", destination: "/organizer", permanent: false },
    ];
  },
  ...(stagingSiteKey ? { env: { NEXT_PUBLIC_TURNSTILE_SITE_KEY: stagingSiteKey } } : {}),
  async headers() {
    return [
      {
        source: "/refund-details/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;