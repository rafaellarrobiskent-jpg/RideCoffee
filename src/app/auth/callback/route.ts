import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getDefaultLandingRoute } from "@/lib/domain";
import { ensureStarterBorderForUser } from "@/lib/borders";
import { hasSupabaseEnv } from "@/lib/supabase/config";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "recovery",
  "signup",
  "invite",
  "magiclink",
  "email_change",
  "email",
]);

function buildRecoveryFailureRedirect(
  origin: string,
  errorCode: string,
  errorDescription?: string | null
) {
  const url = new URL("/reset-password", origin);
  url.searchParams.set("error_code", errorCode || "recovery_link_invalid");
  if (errorDescription) {
    url.searchParams.set("error_description", errorDescription);
  }
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpTypeParam = searchParams.get("type");
  const nextParam = searchParams.get("next");
  const errorParam = searchParams.get("error");
  const errorCodeParam = searchParams.get("error_code");
  const errorDescParam = searchParams.get("error_description");

  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : null;

  const isRecoveryTarget =
    safeNext?.startsWith("/reset-password") || otpTypeParam === "recovery";

  if (!hasSupabaseEnv()) {
    return NextResponse.redirect(`${origin}/login?error=supabase_not_configured`);
  }

  if (errorParam || errorCodeParam) {
    if (isRecoveryTarget) {
      return buildRecoveryFailureRedirect(
        origin,
        errorCodeParam || errorParam || "recovery_link_invalid",
        errorDescParam
      );
    }
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  const supabase = await createServerSupabaseClient();
  let exchanged = false;
  let exchangeError: { code?: string; message?: string } | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    exchanged = !error;
    exchangeError = error;
  } else if (
    tokenHash &&
    otpTypeParam &&
    ALLOWED_OTP_TYPES.has(otpTypeParam as EmailOtpType)
  ) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpTypeParam as EmailOtpType,
    });
    exchanged = !error;
    exchangeError = error;
  }

  if (exchanged) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      await ensureStarterBorderForUser(supabase);

      if (safeNext) {
        return NextResponse.redirect(`${origin}${safeNext}`);
      }

      if (otpTypeParam === "recovery") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }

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

      const target = getDefaultLandingRoute(profile, memberships ?? []);
      return NextResponse.redirect(`${origin}${target}`);
    }

    return NextResponse.redirect(`${origin}${safeNext ?? "/account"}`);
  }

  if (isRecoveryTarget) {
    return buildRecoveryFailureRedirect(
      origin,
      exchangeError?.code || "recovery_link_invalid",
      exchangeError?.message
    );
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
