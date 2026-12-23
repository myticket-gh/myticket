import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  adminMfaRedirectPath,
  isAdminMfaExemptPath,
  needsAdminAal2,
} from "@/lib/auth/admin-mfa";
import { canAccessAdmin, parseAdminAllowlistEmails } from "@/lib/auth/admin-access";
import { queryIsPlatformAdminDb } from "@/lib/auth/platform-admin-db";
import {
  readCfAccessConfigFromEnv,
  verifyCloudflareAccessJwt,
} from "@/lib/cloudflare-access/verify-access-jwt";
import { appEnvironment } from "@/lib/runtime-env";

const AUTH_REFRESH_TIMEOUT_MS = 2500;

type CookieToSet = { name: string; value: string; options?: CookieOptions };

function createSupabaseForRequest(
  request: NextRequest,
  onSet?: (cookiesToSet: CookieToSet[]) => NextResponse,
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = onSet?.(cookiesToSet) ?? NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  return { supabase, getResponse: () => response };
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

function isLocalPreviewHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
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

function adminApiError(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (
    path === "/api/internal" ||
    path.startsWith("/api/internal/") ||
    path === "/refund-details" ||
    path.startsWith("/refund-details/")
  ) {
    return NextResponse.next();
  }

  if (hideInternalPreview(request) && (path.startsWith("/design-system") || isPreviewOrDemoPath(path))) {
    return new NextResponse("Not found", { status: 404 });
  }

  const ctx = createSupabaseForRequest(request);

  if (ctx && hasSupabaseAuthCookie(request)) {
    await refreshSession(() => ctx.supabase.auth.getUser());
  }

  const adminApi = isAdminApiPath(path);
  if (request.nextUrl.pathname.startsWith("/admin") || adminApi) {
    const localPreview = appEnvironment() === "local" && !process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (
      localPreview &&
      (request.nextUrl.pathname === "/admin/limits" ||
        request.nextUrl.pathname === "/api/admin/limit-request")
    ) {
      return NextResponse.next();
    }

    const cfConfig = readCfAccessConfigFromEnv();
    if (cfConfig) {
      const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
      if (!jwt || !(await verifyCloudflareAccessJwt(jwt, cfConfig))) {
        return adminApi
          ? adminApiError("not_found", 404)
          : new NextResponse("Not found", { status: 404 });
      }
    }

    if (!adminApi && request.nextUrl.pathname === "/admin/sign-in") {
      return ctx?.getResponse() ?? NextResponse.next({ request });
    }

    const allowlist = parseAdminAllowlistEmails(process.env.ADMIN_ALLOWLIST_EMAILS);

    if (!ctx) {
      return adminApi
        ? adminApiError("not_found", 404)
        : new NextResponse("Not found", { status: 404 });
    }

    let userData: { user: { email?: string } | null } = { user: null };
    try {
      const result = await Promise.race([
        ctx.supabase.auth.getUser(),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error("auth_refresh_timeout")), AUTH_REFRESH_TIMEOUT_MS);
        }),
      ]);
      userData = result.data;
    } catch {
      userData = { user: null };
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
          ? adminApiError("unauthorized", 401)
          : NextResponse.redirect(new URL("/auth/sign-in?returnTo=/admin", request.url));
      }
      return adminApi
        ? adminApiError("forbidden", 403)
        : new NextResponse("Not found", { status: 404 });
    }

    const pathname = request.nextUrl.pathname;
    if (adminApi || !isAdminMfaExemptPath(pathname)) {
      const { data: aal, error: aalError } =
        await ctx.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aalError || needsAdminAal2(aal?.currentLevel)) {
        if (adminApi) {
          return adminApiError("mfa_required", 403);
        }
        const { data: factors, error: factorsError } = await ctx.supabase.auth.mfa.listFactors();
        if (factorsError) {
          return NextResponse.redirect(new URL("/admin/mfa/enroll", request.url));
        }
        const target = adminMfaRedirectPath(countVerifiedTotpFactors(factors));
        return NextResponse.redirect(new URL(target, request.url));
      }
    }
  }

  return ctx?.getResponse() ?? NextResponse.next({ request });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_next/webpack-hmr|favicon.ico|api/internal(?:/|$)|refund-details(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2)$).*)",
  ],
};
