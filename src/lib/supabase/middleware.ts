import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getDefaultLandingRoute } from "@/lib/domain";
import {
  getSupabaseAnonKey,
  getSupabaseUrl,
  hasSupabaseEnv,
} from "./config";

const PROTECTED_PREFIXES = [
  "/account",
  "/checkout",
  "/owner",
  "/staff",
];

export async function updateSession(request: NextRequest) {
  const response = NextResponse.next({ request });

  if (!hasSupabaseEnv()) {
    return response;
  }

  let supabaseResponse = response;

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[]
      ) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (!user && isProtected) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    const [{ data: profile }, { data: memberships }] = await Promise.all([
      supabase
        .from("profiles")
        .select("account_type")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("business_memberships")
        .select("member_role, is_active")
        .eq("user_id", user.id)
        .eq("is_active", true),
    ]);

    if (pathname === "/login" || pathname === "/register") {
      const nextParam = request.nextUrl.searchParams.get("next");
      if (
        nextParam &&
        nextParam.startsWith("/") &&
        !nextParam.startsWith("//")
      ) {
        const nextUrl = new URL(nextParam, request.url);
        return NextResponse.redirect(nextUrl);
      }
      const target = request.nextUrl.clone();
      target.pathname = getDefaultLandingRoute(profile, memberships ?? []);
      return NextResponse.redirect(target);
    }
  }

  return supabaseResponse;
}
