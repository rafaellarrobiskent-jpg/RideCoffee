"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  classifyRecoveryLinkError,
  formatResetPasswordAuthError,
  resetPasswordSchema,
} from "@/lib/validation";
import { useToast } from "@/components/ToastProvider";

type RecoveryStatus = "checking" | "ready" | "invalid" | "completed";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const [recoveryStatus, setRecoveryStatus] =
    useState<RecoveryStatus>("checking");
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (cancelled) return;
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        setRecoveryNotice(null);
        setRecoveryStatus((prev) => (prev === "completed" ? prev : "ready"));
      }
    });

    const verifyRecoveryState = async () => {
      try {
        const hashRaw =
          typeof window !== "undefined" && window.location.hash.startsWith("#")
            ? window.location.hash.slice(1)
            : "";
        const hashParams = new URLSearchParams(hashRaw);

        const urlErrorCode =
          searchParams.get("error_code") ??
          searchParams.get("error") ??
          hashParams.get("error_code") ??
          hashParams.get("error");
        const urlErrorDesc =
          searchParams.get("error_description") ??
          hashParams.get("error_description");

        const linkError = classifyRecoveryLinkError(urlErrorCode, urlErrorDesc);
        if (linkError) {
          if (!cancelled) {
            setRecoveryNotice(linkError);
            setRecoveryStatus("invalid");
          }
          return;
        }

        const code = searchParams.get("code");
        const tokenHash = searchParams.get("token_hash");
        const otpType = searchParams.get("type");

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (typeof window !== "undefined") {
            window.history.replaceState(null, "", "/reset-password");
          }
          if (error) {
            if (!cancelled) {
              setRecoveryNotice(
                classifyRecoveryLinkError(
                  error.code || "recovery_link_invalid",
                  error.message
                )
              );
              setRecoveryStatus("invalid");
            }
            return;
          }
        } else if (tokenHash && otpType === "recovery") {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (typeof window !== "undefined") {
            window.history.replaceState(null, "", "/reset-password");
          }
          if (error) {
            if (!cancelled) {
              setRecoveryNotice(
                classifyRecoveryLinkError(
                  error.code || "recovery_link_invalid",
                  error.message
                )
              );
              setRecoveryStatus("invalid");
            }
            return;
          }
        }

        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (!cancelled) {
          if (user && !userError) {
            setRecoveryStatus("ready");
          } else {
            setRecoveryNotice(
              "No valid password recovery session was found. Recovery links expire quickly and can only be used once—please request a fresh link below."
            );
            setRecoveryStatus("invalid");
          }
        }
      } catch {
        if (!cancelled) {
          setRecoveryNotice(
            "Could not verify your password recovery session. Please request a fresh password reset link."
          );
          setRecoveryStatus("invalid");
        }
      }
    };

    verifyRecoveryState();

    return () => {
      cancelled = true;
      authSub.subscription.unsubscribe();
    };
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || recoveryStatus !== "ready") return;
    setErrorMsg(null);

    const parsed = resetPasswordSchema.safeParse({
      password,
      confirm_password: confirmPassword,
    });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Please review your new password."
      );
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (error) {
        const formatted = formatResetPasswordAuthError(error);
        setErrorMsg(formatted);
        if (
          formatted.toLowerCase().includes("expired") ||
          formatted.toLowerCase().includes("invalid")
        ) {
          setRecoveryNotice(formatted);
          setRecoveryStatus("invalid");
        }
        return;
      }

      // Sign out the recovery session so returning to Login lets the user verify their new password cleanly
      await supabase.auth.signOut();
      setPassword("");
      setConfirmPassword("");
      setRecoveryStatus("completed");
      showToast("Password updated! You can now sign in.", "success");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not update password."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md items-center px-4 py-12">
      <div className="coffee-card w-full p-7 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2D211B] text-[#F4EFE8] shrink-0">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#2D211B]">
              Set New Password
            </h1>
            <p className="text-xs text-[#65432F]">
              Choose a new password for your RideCoffee account.
            </p>
          </div>
        </div>

        {recoveryStatus === "checking" && (
          <div className="flex items-center gap-2.5 rounded-xl bg-[#F4EFE8] p-4 text-xs sm:text-sm text-[#65432F]">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            <span>Verifying password recovery session...</span>
          </div>
        )}

        {recoveryStatus === "invalid" && (
          <div className="space-y-4">
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm text-rose-800 flex items-start gap-2.5"
            >
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {recoveryNotice ||
                  "This password reset link is invalid or has expired. Please request a fresh reset link."}
              </p>
            </div>
            <Link
              href="/forgot-password"
              className="flex w-full items-center justify-center rounded-xl bg-[#2D211B] py-2.5 text-sm font-semibold text-white hover:bg-[#65432F] transition"
            >
              Request New Reset Link
            </Link>
            <div className="text-center">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#65432F] hover:text-[#2D211B]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Return to Login
              </Link>
            </div>
          </div>
        )}

        {recoveryStatus === "completed" && (
          <div className="space-y-4">
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs sm:text-sm text-emerald-900 flex items-start gap-2.5"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-700" />
              <div>
                <p className="font-bold">Password Updated Successfully</p>
                <p className="mt-1 leading-relaxed">
                  Your RideCoffee password has been saved. Please return to the
                  login page and sign in with your new password.
                </p>
              </div>
            </div>
            <Link
              href="/login?reset=success"
              className="flex w-full items-center justify-center rounded-xl bg-[#2D211B] py-2.5 text-sm font-semibold text-white hover:bg-[#65432F] transition"
            >
              Return to Login
            </Link>
          </div>
        )}

        {recoveryStatus === "ready" && (
          <>
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="reset-new-password"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
                >
                  New Password * (8+ chars)
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="reset-new-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-3.5 pr-10 text-sm outline-none focus:border-[#A47756]"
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

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
                >
                  Confirm New Password *
                </label>
                <input
                  id="reset-confirm-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D211B] py-2.5 text-sm font-semibold text-white hover:bg-[#65432F] transition disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{saving ? "Saving..." : "Save New Password"}</span>
              </button>
            </form>

            <div className="border-t border-[#E4D8CA] pt-4 text-center">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#65432F] hover:text-[#2D211B]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Return to Login
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#65432F]">
          Loading password recovery...
        </div>
      }
    >
      <ResetPasswordContent />
    </React.Suspense>
  );
}
