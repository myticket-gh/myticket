import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { NextConfig } from "next";

import { CONTENT_SECURITY_POLICY, PERMISSIONS_POLICY } from "./src/lib/security/headers";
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

const PUBLIC_ASSET_CACHE = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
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
      { source: "/login", destination: "/auth/sign-in", permanent: false },
      { source: "/signin", destination: "/auth/sign-in", permanent: false },
      { source: "/signup", destination: "/auth/sign-in", permanent: false },
      { source: "/register", destination: "/auth/sign-in", permanent: false },
      { source: "/gate", destination: "/gate-scanner", permanent: false },
      { source: "/browse", destination: "/events", permanent: false },
      { source: "/legal/terms", destination: "/terms", permanent: false },
      { source: "/legal/privacy", destination: "/privacy", permanent: false },
    ];
  },
  ...(stagingSiteKey ? { env: { NEXT_PUBLIC_TURNSTILE_SITE_KEY: stagingSiteKey } } : {}),
  async headers() {
    return [
      {
        source: "/home/:path*",
        headers: PUBLIC_ASSET_CACHE,
      },
      {
        source: "/fonts/:path*",
        headers: PUBLIC_ASSET_CACHE,
      },
      {
        source: "/posters/:path*",
        headers: PUBLIC_ASSET_CACHE,
      },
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
          { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
        ],
      },
    ];
  },
};

export default nextConfig;
