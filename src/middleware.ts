import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { canAccessAdmin, parseAdminAllowlistEmails } from "@/lib/auth/admin-access";
import { isProduction } from "@/lib/env";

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

export async function middleware(request: NextRequest) {
  if (isProduction() && request.nextUrl.pathname.startsWith("/design-system")) {
    return new NextResponse("Not found", { status: 404 });
  }

  const ctx = createSupabaseForRequest(request);

  if (ctx) {
    await ctx.supabase.auth.getUser();
  }

  if (request.nextUrl.pathname.startsWith("/admin")) {
    const allowlist = parseAdminAllowlistEmails(process.env.ADMIN_ALLOWLIST_EMAILS);

    if (!ctx) {
      return new NextResponse("Not found", { status: 404 });
    }

    const { data: userData } = await ctx.supabase.auth.getUser();
    const email = userData.user?.email;

    let isPlatformAdminDb = false;
    if (userData.user) {
      const { data: dbAdmin, error } = await ctx.supabase.rpc("is_platform_admin");
      if (!error && dbAdmin === true) {
        isPlatformAdminDb = true;
      }
    }

    const allowed = canAccessAdmin({
      userEmail: email,
      allowlistEmails: allowlist,
      isPlatformAdminDb,
    });

    if (!allowed) {
      if (!email) {
        return NextResponse.redirect(new URL("/auth/sign-in?returnTo=/admin", request.url));
      }
      return new NextResponse("Not found", { status: 404 });
    }
  }

  return ctx?.getResponse() ?? NextResponse.next({ request });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2)$).*)",
  ],
};