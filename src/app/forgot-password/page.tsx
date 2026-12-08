"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Coffee, Loader2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buildAuthCallbackUrl } from "@/lib/supabase/config";
import {
  forgotPasswordSchema,
  formatForgotPasswordAuthError,
} from "@/lib/validation";
import { useToast } from "@/components/ToastProvider";

export default function ForgotPasswordPage() {
  const { showToast } = useToast();

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setErrorMsg(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Please enter a valid email address."
      );
      return;
    }

    const cleanEmail = parsed.data.email;
    setEmail(cleanEmail);
    setSubmitting(true);

    try {
      const supabase = createClient();
      const redirectTo = buildAuthCallbackUrl(
        "/reset-password",
        window.location.origin
      );

      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      });

      if (error) {
        const formatted = formatForgotPasswordAuthError(error, cleanEmail);
        if (formatted !== null) {
          setErrorMsg(formatted);
          return;
        }
      }

      setSubmittedEmail(cleanEmail);
      showToast("Password recovery request submitted.", "success");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Unable to send password reset instructions right now."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md items-center px-4 py-12">
      <div className="coffee-card w-full p-7 sm:p-8 space-y-5">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2D211B] text-[#F4EFE8]">
            <Coffee className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[#2D211B]">
            Forgot Password
          </h1>
          <p className="mt-1 text-sm text-[#65432F]">
            Enter the email address linked to your RideCoffee account to request a
            password recovery link.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        {submittedEmail ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs sm:text-sm text-emerald-900 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-700" />
              <div className="space-y-1">
                <p className="font-bold">Password Reset Request Processed</p>
                <p className="leading-relaxed">
                  If an account exists for <strong>{submittedEmail}</strong>, a
                  password recovery link has been sent. Please check your inbox and
                  spam folder.
                </p>
                <p className="text-[11px] text-emerald-800/90 leading-relaxed">
                  Note: Actual inbox delivery requires Supabase Custom SMTP (or
                  an authorized team email under Supabase&apos;s default mailer) and
                  a matching Redirect URL in Supabase Authentication settings.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]"
              >
                Email Address *
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
                <input
                  id="forgot-email"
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

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D211B] py-2.5 text-sm font-semibold text-white hover:bg-[#65432F] transition disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{submitting ? "Sending Reset Link..." : "Send Reset Link"}</span>
            </button>
          </form>
        )}

        <div className="border-t border-[#E4D8CA] pt-4 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#65432F] hover:text-[#2D211B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Return to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
