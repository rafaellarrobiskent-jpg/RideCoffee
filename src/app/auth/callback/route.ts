import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getDefaultLandingRoute } from "@/lib/domain";
import { ensureStarterBorderForUser } from "@/lib/borders";
import {
  hasSupabaseEnv,
  resolveCallbackOrigin,
  sanitizeNextPath,
} from "@/lib/supabase/config";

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

function isPkceVerifierMissing(error?: {
  code?: string;
  message?: string;
} | null): boolean {
  const text = `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
  return (
    text.includes("pkce_code_verifier_not_found") ||
    text.includes("code verifier")
  );
}

function isExpiredOrUsedLinkError(
  code?: string | null,
  description?: string | null
): boolean {
  const text = `${code ?? ""} ${description ?? ""}`.toLowerCase();
  return (
    text.includes("otp_expired") ||
    text.includes("expired") ||
    text.includes("already") ||
    text.includes("used")
  );
}

async function resolvePostConfirmationTarget(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  user: { id: string; user_metadata?: Record<string, unknown> },
  safeNext: string | null,
  otpTypeParam: string | null
): Promise<string> {
  if (safeNext) {
    return safeNext;
  }

  if (otpTypeParam === "recovery") {
    return "/reset-password";
  }

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase
      .from("profiles")
      .select("account_type")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("business_memberships")
      .select(
        "business_id, member_role, is_active, business:businesses(id, business_status)"
      )
      .eq("user_id", user.id)
      .eq("is_active", true),
  ]);

  const effectiveProfile =
    profile ??
    ({
      account_type:
        user.user_metadata?.account_type === "business_owner"
          ? "business_owner"
          : "customer",
    } as const);

  const activeMemberships = (memberships ?? []).filter((m) => m.is_active);
  const activeOwnerShopIds: string[] = [];

  for (const row of activeMemberships) {
    if (row.member_role === "owner" && row.business_id) {
      const biz = Array.isArray(row.business) ? row.business[0] : row.business;
      if (!biz || biz.business_status !== "closed") {
        activeOwnerShopIds.push(row.business_id);
      }
    }
  }

  // Also check direct owned businesses in case membership lookup lagged
  if (
    activeOwnerShopIds.length === 0 &&
    effectiveProfile.account_type === "business_owner"
  ) {
    try {
      const { data: ownedRows } = await supabase
        .from("businesses")
        .select("id")
        .eq("owner_id", user.id)
        .neq("business_status", "closed");
      for (const row of ownedRows ?? []) {
        if (row.id && !activeOwnerShopIds.includes(row.id)) {
          activeOwnerShopIds.push(row.id);
        }
      }
    } catch {
      // Fallback to membership state cleanly
    }
  }

  if (
    effectiveProfile.account_type === "business_owner" ||
    activeOwnerShopIds.length > 0
  ) {
    if (activeOwnerShopIds.length === 0) {
      return "/owner/onboarding";
    }
    if (activeOwnerShopIds.length === 1) {
      return `/owner/businesses/${activeOwnerShopIds[0]}/dashboard`;
    }
    return "/owner";
  }

  return getDefaultLandingRoute(effectiveProfile, activeMemberships);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = resolveCallbackOrigin(request);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpTypeParam = searchParams.get("type");
  const nextParam = searchParams.get("next");
  const errorParam = searchParams.get("error");
  const errorCodeParam = searchParams.get("error_code");
  const errorDescParam = searchParams.get("error_description");

  const safeNext = sanitizeNextPath(nextParam);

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
    const loginError = isExpiredOrUsedLinkError(
      errorCodeParam || errorParam,
      errorDescParam
    )
      ? "confirmation_link_expired"
      : "auth_callback_failed";
    return NextResponse.redirect(`${origin}/login?error=${loginError}`);
  }

  const supabase = await createServerSupabaseClient();
  let exchanged = false;
  let exchangeError: { code?: string; message?: string } | null = null;
  let pkceFallbackVerified = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    exchanged = !error;
    exchangeError = error;
    if (error && !isRecoveryTarget && isPkceVerifierMissing(error)) {
      pkceFallbackVerified = true;
    }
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
      const target = await resolvePostConfirmationTarget(
        supabase,
        user,
        safeNext,
        otpTypeParam
      );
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

  if (pkceFallbackVerified) {
    const loginUrl = new URL("/login", origin);
    loginUrl.searchParams.set("verified", "confirmed");
    if (safeNext) {
      loginUrl.searchParams.set("next", safeNext);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (isExpiredOrUsedLinkError(exchangeError?.code, exchangeError?.message)) {
    return NextResponse.redirect(`${origin}/login?error=confirmation_link_expired`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
