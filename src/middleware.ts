import createMiddleware from "next-intl/middleware";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";

const handleI18nRouting = createMiddleware(routing);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip i18n for API webhooks and health checks
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const response = handleI18nRouting(request);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseAnonKey) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const localeMatch = pathname.match(/^\/(ar|en)(\/|$)/);
    const locale = localeMatch?.[1] ?? "ar";
    const pathWithoutLocale = pathname.replace(/^\/(ar|en)/, "") || "/";

    const isProtectedAccount = pathWithoutLocale.startsWith("/account");
    const isProtectedAdmin = pathWithoutLocale.startsWith("/admin");

    if ((isProtectedAccount || isProtectedAdmin) && !user) {
      const loginUrl = new URL(`/${locale}/login`, request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (isProtectedAdmin && user) {
      const { data: isAdmin } = await supabase.rpc("is_admin");
      if (!isAdmin) {
        return NextResponse.redirect(new URL(`/${locale}`, request.url));
      }
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next|_vercel|assets|.*\\..*).*)"],
};
