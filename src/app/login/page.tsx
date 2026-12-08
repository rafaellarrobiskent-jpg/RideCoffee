"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Coffee,
  Eye,
  EyeOff,
  Github,
  KeyRound,
  Loader2,
  Mail,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buildAuthCallbackUrl } from "@/lib/supabase/config";
import { getDefaultLandingRoute } from "@/lib/domain";
import { formatLoginAuthError, loginSchema } from "@/lib/validation";
import { useToast } from "@/components/ToastProvider";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const nextParam = searchParams.get("next");
  const callbackError = searchParams.get("error");
  const resetDone = searchParams.get("reset");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    callbackError === "auth_callback_failed"
      ? "Authentication verification failed or the link expired. Please sign in again."
      : null
  );

  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Please enter your email and password."
      );
      return;
    }

    const cleanEmail = parsed.data.email;
    setEmail(cleanEmail);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: parsed.data.password,
      });

      if (error) {
        setErrorMsg(formatLoginAuthError(error));
        return;
      }

      let target = safeNext ?? "/account";
      if (!safeNext && data.user) {
        const [{ data: profile }, { data: memberships }] = await Promise.all([
          supabase
            .from("profiles")
            .select("account_type")
            .eq("id", data.user.id)
            .maybeSingle(),
          supabase
            .from("business_memberships")
            .select("member_role, is_active")
            .eq("user_id", data.user.id)
            .eq("is_active", true),
        ]);
        target = getDefaultLandingRoute(profile, memberships ?? []);
      }

      showToast("Welcome back to RideCoffee!", "success");
      router.push(target);
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to sign in right now."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setOauthLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = buildAuthCallbackUrl(safeNext, window.location.origin);

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });

      if (error) {
        setErrorMsg(
          `Google sign-in failed: ${error.message}. Ensure Google OAuth provider is configured in Supabase.`
        );
        setOauthLoading(false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Google OAuth unavailable."
      );
      setOauthLoading(false);
    }
  };

  const handleGithubLogin = async () => {
    setErrorMsg(null);
    setOauthLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = buildAuthCallbackUrl(safeNext, window.location.origin);

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "github",
        options: { redirectTo },
      });

      if (error) {
        setErrorMsg(
          `GitHub sign-in failed: ${error.message}. Ensure GitHub OAuth provider is configured in Supabase.`
        );
        setOauthLoading(false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "GitHub OAuth unavailable."
      );
      setOauthLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md items-center px-4 py-12">
      <div className="coffee-card w-full p-7 sm:p-8">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2D211B] text-[#F4EFE8]">
            <Coffee className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[#2D211B]">
            Sign In to RideCoffee
          </h1>
          <p className="mt-1 text-sm text-[#65432F]">
            Access your customer orders, coffee shop workspace, or staff portal.
          </p>
        </div>

        {resetDone === "success" && !errorMsg && (
          <div
            role="status"
            className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800"
          >
            Your password has been updated. Sign in with your new password below.
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleLogin} noValidate className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
            >
              Email Address
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
              <input
                id="login-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#2D211B] outline-none focus:border-[#A47756]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-[#A47756] hover:text-[#65432F] hover:underline"
              >
                Forgot Password?
              </Link>
            </div>
            <div className="relative mt-1.5">
              <KeyRound className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-10 pr-10 text-sm text-[#2D211B] outline-none focus:border-[#A47756]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label="Toggle password visibility"
                className="absolute right-3 top-2.5 text-[#7F6B5D] hover:text-[#2D211B]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || oauthLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D211B] py-2.5 text-sm font-semibold text-white hover:bg-[#65432F] transition disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{loading ? "Signing in..." : "Sign In"}</span>
          </button>

          <div className="relative py-2">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#E4D8CA]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2.5 text-[#7F6B5D]">Or optional</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading || oauthLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/50 py-2.5 text-sm font-semibold text-[#2D211B] hover:bg-[#F4EFE8] transition disabled:opacity-60"
          >
            {oauthLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span className="text-base font-bold text-[#65432F]">G</span>
            )}
            <span>Continue with Google</span>
          </button>

          <button
            type="button"
            onClick={handleGithubLogin}
            disabled={loading || oauthLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/50 py-2.5 text-sm font-semibold text-[#2D211B] hover:bg-[#F4EFE8] transition disabled:opacity-60"
          >
            {oauthLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Github className="h-4 w-4" />
            )}
            <span>Continue with GitHub</span>
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#65432F]">
          New to RideCoffee?{" "}
          <Link
            href={safeNext ? `/register?next=${encodeURIComponent(safeNext)}` : "/register"}
            className="font-semibold text-[#A47756] hover:text-[#2D211B]"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#65432F]">
          Loading sign-in...
        </div>
      }
    >
      <LoginFormContent />
    </React.Suspense>
  );
}
