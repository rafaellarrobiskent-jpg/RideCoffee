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
  Phone,
  Store,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  formatRegistrationAuthError,
  registerSchema,
} from "@/lib/validation";
import { useToast } from "@/components/ToastProvider";
import type { AccountType } from "@/lib/types";

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const initialTypeParam = searchParams.get("type");
  const nextParam = searchParams.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : null;

  const [accountType, setAccountType] = useState<AccountType>(
    initialTypeParam === "business_owner" ? "business_owner" : "customer"
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsed = registerSchema.safeParse({
      full_name: fullName,
      email,
      phone_number: phoneNumber,
      account_type: accountType,
      password,
      confirm_password: confirmPassword,
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Please review your registration details."
      );
      return;
    }

    const {
      full_name: cleanFullName,
      email: cleanEmail,
      phone_number: cleanPhone,
      password: validPassword,
    } = parsed.data;

    setEmail(cleanEmail);
    setLoading(true);
    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (safeNext) {
        callbackUrl.searchParams.set("next", safeNext);
      } else if (accountType === "business_owner") {
        callbackUrl.searchParams.set("next", "/owner/onboarding");
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: validPassword,
        options: {
          data: {
            full_name: cleanFullName,
            account_type: accountType,
          },
          emailRedirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        setErrorMsg(formatRegistrationAuthError(error, cleanEmail));
        return;
      }

      // When email confirmation is enabled, Supabase returns empty identities for existing accounts
      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setErrorMsg(
          "An account with this email address already exists. Please sign in or reset your password."
        );
        return;
      }

      if (data.session && cleanPhone) {
        await supabase
          .from("profiles")
          .update({ phone_number: cleanPhone })
          .eq("id", data.session.user.id);
      }

      if (data.session) {
        showToast("Account created! Welcome to RideCoffee.", "success");
        if (safeNext) {
          router.push(safeNext);
        } else if (accountType === "business_owner") {
          router.push("/owner/onboarding");
        } else {
          router.push("/account");
        }
        router.refresh();
      } else {
        setSuccessMsg(
          `Registration successful! Please check ${cleanEmail} and click the confirmation link before signing in.`
        );
        setPassword("");
        setConfirmPassword("");
        showToast("Verification email sent!", "info");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not complete registration."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setOauthLoading(true);
    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (safeNext) {
        callbackUrl.searchParams.set("next", safeNext);
      } else if (accountType === "business_owner") {
        callbackUrl.searchParams.set("next", "/owner/onboarding");
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });
      if (error) {
        setErrorMsg(
          `Google sign-in failed: ${error.message}. Ensure Google OAuth is configured in Supabase Auth.`
        );
        setOauthLoading(false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Google sign-in unavailable."
      );
      setOauthLoading(false);
    }
  };

  const handleGithubSignUp = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setOauthLoading(true);
    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (safeNext) {
        callbackUrl.searchParams.set("next", safeNext);
      } else if (accountType === "business_owner") {
        callbackUrl.searchParams.set("next", "/owner/onboarding");
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "github",
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });
      if (error) {
        setErrorMsg(
          `GitHub sign-in failed: ${error.message}. Ensure GitHub OAuth is configured in Supabase Auth.`
        );
        setOauthLoading(false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "GitHub sign-in unavailable."
      );
      setOauthLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-lg items-center px-4 py-12">
      <div className="coffee-card w-full p-7 sm:p-8">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2D211B] text-[#F4EFE8]">
            <Coffee className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[#2D211B]">
            Create Your RideCoffee Account
          </h1>
          <p className="mt-1 text-sm text-[#65432F]">
            Join RideCoffee as a coffee customer or launch your own coffee shop
            workspace. One account works for both!
          </p>
        </div>

        {/* Account Type Selector */}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setAccountType("customer")}
            className={`rounded-xl border p-3.5 text-left transition ${
              accountType === "customer"
                ? "border-[#2D211B] bg-[#2D211B] text-white"
                : "border-[#E4D8CA] bg-white text-[#2D211B] hover:border-[#A47756]"
            }`}
          >
            <User className="h-4 w-4 mb-1" />
            <p className="text-xs font-bold">Customer</p>
            <p
              className={`text-[11px] mt-0.5 ${
                accountType === "customer" ? "text-[#C19A7B]" : "text-[#7F6B5D]"
              }`}
            >
              Order from coffee shops &amp; collect borders
            </p>
          </button>

          <button
            type="button"
            onClick={() => setAccountType("business_owner")}
            className={`rounded-xl border p-3.5 text-left transition ${
              accountType === "business_owner"
                ? "border-[#2D211B] bg-[#2D211B] text-white"
                : "border-[#E4D8CA] bg-white text-[#2D211B] hover:border-[#A47756]"
            }`}
          >
            <Store className="h-4 w-4 mb-1" />
            <p className="text-xs font-bold">Business Owner</p>
            <p
              className={`text-[11px] mt-0.5 ${
                accountType === "business_owner"
                  ? "text-[#C19A7B]"
                  : "text-[#7F6B5D]"
              }`}
            >
              Create your own coffee shop &amp; menu
            </p>
          </button>
        </div>

        <p className="mt-3 rounded-xl bg-[#F4EFE8] px-3 py-2 text-[11px] text-[#65432F]">
          <strong>Staff members:</strong> Staff access is granted through an owner
          email invitation link rather than public self-selection.
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800"
          >
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800"
          >
            {successMsg}
          </div>
        )}

        <form onSubmit={handleRegister} noValidate className="mt-5 space-y-3.5">
          <div>
            <label
              htmlFor="register-full-name"
              className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
            >
              Full Name *
            </label>
            <div className="relative mt-1">
              <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
              <input
                id="register-full-name"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#A47756]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="register-email"
              className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
            >
              Email Address *
            </label>
            <div className="relative mt-1">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
              <input
                id="register-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#A47756]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="register-phone"
              className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
            >
              Phone Number (Optional)
            </label>
            <div className="relative mt-1">
              <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
              <input
                id="register-phone"
                type="tel"
                autoComplete="tel"
                maxLength={20}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="09XX XXX XXXX"
                className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#A47756]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="register-password"
                className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
              >
                Password * (8+ chars)
              </label>
              <div className="relative mt-1">
                <KeyRound className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
                <input
                  id="register-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-10 pr-9 text-sm outline-none focus:border-[#A47756]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2.5 top-2.5 text-[#7F6B5D] hover:text-[#2D211B]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="register-confirm-password"
                className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
              >
                Confirm Password *
              </label>
              <input
                id="register-confirm-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || oauthLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D211B] py-2.5 text-sm font-semibold text-white hover:bg-[#65432F] transition disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {loading
                ? "Creating account..."
                : accountType === "business_owner"
                ? "Register as Business Owner"
                : "Register Customer Account"}
            </span>
          </button>

          <div className="relative py-1.5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#E4D8CA]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2.5 text-[#7F6B5D]">Or optional</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignUp}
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
            onClick={handleGithubSignUp}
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
          Already have an account?{" "}
          <Link
            href={safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : "/login"}
            className="font-semibold text-[#A47756] hover:text-[#2D211B]"
          >
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#65432F]">
          Loading registration...
        </div>
      }
    >
      <RegisterFormContent />
    </React.Suspense>
  );
}
