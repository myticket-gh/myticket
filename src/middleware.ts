import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  adminMfaRedirectPath,
  isAdminMfaExemptPath,
  needsAdminAal2,
} from "@/lib/auth/admin-mfa";
import { canAccessAdmin, parseAdminAllowlistEmails } from "@/lib/auth/admin-access";
import { queryIsPlatformAdminDb } from "@/lib/auth/platform-admin-db";
import { applyCacheHeaders, isCacheablePublicPage } from "@/lib/cache/edge-headers";
import {
  readCfAccessConfigFromEnv,
  verifyCloudflareAccessJwt,
} from "@/lib/cloudflare-access/verify-access-jwt";
import { appEnvironment } from "@/lib/runtime-env";
import { applySecurityHeaders } from "@/lib/security/headers";

const AUTH_REFRESH_TIMEOUT_MS = 2500;
const ACCESS_TOKEN_FRESH_WINDOW_SECONDS = 300;

type CookieToSet = { name: string; value: string; options?: CookieOptions };

/**
 * Single-flight map for concurrent auth refreshes within the same Worker isolate.
 * Prevents two simultaneous requests (e.g. navigation + RSC prefetch) from racing
 * to rotate the same Supabase refresh token and falsely bouncing a signed-in user
 * back to /auth/sign-in.
 */
const inflightAuthRefreshes = new Map<string, Promise<CookieToSet[]>>();

function isLocalPreviewHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

function isHttpsRequest(request: NextRequest): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded === "https") return true;
  if (forwarded === "http") return false;
  return request.nextUrl.protocol === "https:";
}

function applyRotatedCookies(
  request: NextRequest,
  response: NextResponse,
  cookiesToSet: CookieToSet[],
  isHttps: boolean,
): NextResponse {
  if (cookiesToSet.length === 0) return response;
  cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
  const next = NextResponse.next({ request });
  cookiesToSet.forEach(({ name, value, options }) =>
    next.cookies.set(name, value, {
      ...options,
      secure: isHttps ? true : options?.secure,
      sameSite: options?.sameSite ?? "lax",
    }),
  );
  return next;
}

function createSupabaseForRequest(
  request: NextRequest,
  isHttps: boolean,
  onSet?: (cookiesToSet: CookieToSet[]) => NextResponse,
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  let response = NextResponse.next({ request });
  let latestCookies: CookieToSet[] = [];

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        latestCookies = cookiesToSet;
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = onSet?.(cookiesToSet) ?? NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, {
            ...options,
            secure: isHttps ? true : options?.secure,
            sameSite: options?.sameSite ?? "lax",
          }),
        );
      },
    },
  });

  return { supabase, getResponse: () => response, getCookiesToSet: () => latestCookies };
}

function countVerifiedTotpFactors(
  factors: { totp?: { status?: string }[] } | null | undefined,
): number {
  const totp = factors?.totp ?? [];
  return totp.filter((f) => f.status === "verified").length;
}

function isAdminApiPath(pathname: string): boolean {
  return pathname === "/api/admin" || pathname.startsWith("/api/admin/");
}

function isPreviewOrDemoPath(pathname: string): boolean {
  return (
    pathname === "/preview" ||
    pathname.startsWith("/preview/") ||
    pathname === "/api/demo" ||
    pathname.startsWith("/api/demo/")
  );
}

/** Hide design-system and preview fixtures on deployed hosts. Local Playwright keeps them. */
function hideInternalPreview(request: NextRequest): boolean {
  const environment = appEnvironment();
  if (environment === "production") return true;
  if (environment === "local") return false;
  return !isLocalPreviewHost(request.nextUrl.hostname);
}

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((cookie) => cookie.name.includes("auth-token"));
}

function authCookieFingerprint(request: NextRequest): string {
  return request.cookies
    .getAll()
    .filter((cookie) => cookie.name.includes("auth-token"))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join(";");
}

// This untrusted claim only decides whether to refresh. Authorization still uses getUser().
function decodeCookieJson(value: string): unknown {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function accessTokenIsFresh(request: NextRequest): boolean {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url) return false;
    const key = `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
    const all = request.cookies.getAll().filter(
      (cookie) => cookie.name === key || cookie.name.startsWith(`${key}.`),
    );
    const whole = all.filter((cookie) => cookie.name === key);
    let value = "";
    if (whole.length > 0) {
      if (all.length !== 1) return false;
      value = whole[0].value;
    } else {
      if (all.length === 0) return false;
      for (let i = 0; i < all.length; i++) {
        const chunks = all.filter((cookie) => cookie.name === `${key}.${i}`);
        if (chunks.length !== 1 || !chunks[0].value) return false;
        value += chunks[0].value;
      }
    }

    const session = (value.startsWith("base64-")
      ? decodeCookieJson(value.slice("base64-".length))
      : JSON.parse(value)) as { access_token?: unknown; expires_at?: unknown } | null;
    if (!session || typeof session.access_token !== "string") return false;
    const parts = session.access_token.split(".");
    if (parts.length !== 3) return false;
    const claims = decodeCookieJson(parts[1]) as { exp?: unknown } | null;
    const exp = claims?.exp;
    const now = Date.now() / 1000;
    if (typeof exp !== "number" || !Number.isFinite(exp) || exp - now <= ACCESS_TOKEN_FRESH_WINDOW_SECONDS) {
      return false;
    }
    if (
      session.expires_at !== undefined &&
      (typeof session.expires_at !== "number" ||
        !Number.isFinite(session.expires_at) ||
        session.expires_at - now <= ACCESS_TOKEN_FRESH_WINDOW_SECONDS)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function refreshSession(
  getUser: () => Promise<unknown>,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      getUser(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("auth_refresh_timeout")), AUTH_REFRESH_TIMEOUT_MS);
      }),
    ]);
  } catch {
    /* A slow or missing Auth response must not stall the page. */
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function refreshSessionSingleFlight(
  request: NextRequest,
  isHttps: boolean,
): Promise<NextResponse> {
  const fingerprint = authCookieFingerprint(request);
  const existing = fingerprint ? inflightAuthRefreshes.get(fingerprint) : undefined;
  if (existing) {
    const cookiesToSet = await existing;
    return applyRotatedCookies(request, NextResponse.next({ request }), cookiesToSet, isHttps);
  }

  const ctx = createSupabaseForRequest(request, isHttps);
  if (!ctx) return NextResponse.next({ request });

  const work = (async () => {
    await refreshSession(() => ctx.supabase.auth.getUser());
    return ctx.getCookiesToSet();
  })();

  if (fingerprint) {
    inflightAuthRefreshes.set(fingerprint, work);
  }
  try {
    await work;
    return ctx.getResponse();
  } finally {
    if (fingerprint && inflightAuthRefreshes.get(fingerprint) === work) {
      inflightAuthRefreshes.delete(fingerprint);
    }
  }
}

function adminApiError(error: string, status: number, isHttps: boolean): NextResponse {
  return applySecurityHeaders(NextResponse.json({ error }, { status }), isHttps);
}

export async function middleware(request: NextRequest) {
  const isHttps = isHttpsRequest(request);

  if (!isHttps && !isLocalPreviewHost(request.nextUrl.hostname)) {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = "https:";
    return applySecurityHeaders(NextResponse.redirect(httpsUrl, 308), true);
  }

  const path = request.nextUrl.pathname;
  if (
    path === "/api/internal" ||
    path.startsWith("/api/internal/") ||
    path === "/refund-details" ||
    path.startsWith("/refund-details/")
  ) {
    return applySecurityHeaders(NextResponse.next(), isHttps);
  }

  if (hideInternalPreview(request) && (path.startsWith("/design-system") || isPreviewOrDemoPath(path))) {
    return applySecurityHeaders(new NextResponse("Not found", { status: 404 }), isHttps);
  }

  const adminApi = isAdminApiPath(path);
  const isAdminPath = request.nextUrl.pathname.startsWith("/admin") || adminApi;
  const hasAuthCookie = hasSupabaseAuthCookie(request);

  // Only instantiate Supabase & refresh in middleware when the user has an auth cookie
  // whose access token is expired or within 5 minutes of expiry. Fresh tokens skip
  // redundant middleware getUser() calls (Server Components still verify via getUser()),
  // saving Worker CPU and avoiding concurrent refresh-token rotation races.
  if (!isAdminPath) {
    const response =
      hasAuthCookie && !accessTokenIsFresh(request)
        ? await refreshSessionSingleFlight(request, isHttps)
        : NextResponse.next({ request });

    const cacheablePublic = isCacheablePublicPage(
      request.method,
      path,
      request.nextUrl.searchParams,
      hasAuthCookie,
    );
    return applyCacheHeaders(applySecurityHeaders(response, isHttps), {
      cacheablePublic,
      hasAuthCookie,
    });
  }

  const localPreview = appEnvironment() === "local" && !process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    localPreview &&
    (request.nextUrl.pathname === "/admin/limits" || request.nextUrl.pathname === "/api/admin/limit-request")
  ) {
    return applyCacheHeaders(applySecurityHeaders(NextResponse.next(), isHttps), {
      cacheablePublic: false,
      hasAuthCookie,
    });
  }

  const cfConfig = readCfAccessConfigFromEnv();
  if (cfConfig) {
    const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
    if (!jwt || !(await verifyCloudflareAccessJwt(jwt, cfConfig))) {
      return adminApi
        ? adminApiError("not_found", 404, isHttps)
        : applySecurityHeaders(new NextResponse("Not found", { status: 404 }), isHttps);
    }
  }

  if (!adminApi && path === "/admin/sign-in") {
    return applyCacheHeaders(applySecurityHeaders(NextResponse.next({ request }), isHttps), {
      cacheablePublic: false,
      hasAuthCookie,
    });
  }

  const allowlist = parseAdminAllowlistEmails(process.env.ADMIN_ALLOWLIST_EMAILS);
  const ctx = createSupabaseForRequest(request, isHttps);

  if (!ctx) {
    return adminApi
      ? adminApiError("not_found", 404, isHttps)
      : applySecurityHeaders(new NextResponse("Not found", { status: 404 }), isHttps);
  }

  let userData: { user: { email?: string } | null } = { user: null };
  let adminTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      ctx.supabase.auth.getUser(),
      new Promise<never>((_, reject) => {
        adminTimer = setTimeout(() => reject(new Error("auth_refresh_timeout")), AUTH_REFRESH_TIMEOUT_MS);
      }),
    ]);
    userData = result.data;
  } catch {
    userData = { user: null };
  } finally {
    if (adminTimer) clearTimeout(adminTimer);
  }
  const email = userData.user?.email;

  const isPlatformAdminDb = userData.user
    ? await queryIsPlatformAdminDb((fn) => ctx.supabase.rpc(fn))
    : false;

  const allowed = canAccessAdmin({
    userEmail: email,
    allowlistEmails: allowlist,
    isPlatformAdminDb,
  });

  if (!allowed) {
    if (!email) {
      return adminApi
        ? adminApiError("unauthorized", 401, isHttps)
        : applySecurityHeaders(
            NextResponse.redirect(new URL("/auth/sign-in?returnTo=/admin", request.url)),
            isHttps,
          );
    }
    return adminApi
      ? adminApiError("forbidden", 403, isHttps)
      : applySecurityHeaders(new NextResponse("Not found", { status: 404 }), isHttps);
  }

  if (adminApi || !isAdminMfaExemptPath(path)) {
    const { data: aal, error: aalError } =
      await ctx.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalError || needsAdminAal2(aal?.currentLevel)) {
      if (adminApi) {
        return adminApiError("mfa_required", 403, isHttps);
      }
      const { data: factors, error: factorsError } = await ctx.supabase.auth.mfa.listFactors();
      if (factorsError) {
        return applySecurityHeaders(
          NextResponse.redirect(new URL("/admin/mfa/enroll", request.url)),
          isHttps,
        );
      }
      const target = adminMfaRedirectPath(countVerifiedTotpFactors(factors));
      return applySecurityHeaders(NextResponse.redirect(new URL(target, request.url)), isHttps);
    }
  }

  return applyCacheHeaders(applySecurityHeaders(ctx.getResponse(), isHttps), {
    cacheablePublic: false,
    hasAuthCookie: true,
  });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_next/webpack-hmr|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml|sw.js|api/internal(?:/|$)|refund-details(?:/|$)|.*\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|ttf|otf|css|js|map)$).*)",
  ],
};
