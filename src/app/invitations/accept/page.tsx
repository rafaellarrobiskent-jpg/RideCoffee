"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Briefcase, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

function AcceptInvitationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const { showToast } = useToast();

  const [accepting, setAccepting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [acceptedInfo, setAcceptedInfo] = useState<{
    business_id: string;
    business_name: string;
    member_role: string;
    invited_role?: string;
    already_member?: boolean;
    role_preserved?: boolean;
    status?: string;
    message?: string;
  } | null>(null);

  const handleAccept = async () => {
    setErrorMsg(null);
    if (!token) {
      setErrorMsg("Missing invitation token in URL.");
      return;
    }

    setAccepting(true);
    try {
      const res = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();

      if (res.status === 401) {
        const nextUrl = `/invitations/accept?token=${encodeURIComponent(token)}`;
        router.push(`/login?next=${encodeURIComponent(nextUrl)}`);
        return;
      }

      if (!res.ok) {
        setErrorMsg(data.error || "Could not accept invitation.");
        return;
      }

      setAcceptedInfo(data.membership);
      showToast(
        data.membership.message ||
          `Joined ${data.membership.business_name} as ${data.membership.member_role}!`,
        data.membership.already_member ? "info" : "success"
      );
    } catch {
      setErrorMsg("Network error while verifying invitation.");
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-lg items-center px-4 py-12">
      <div className="coffee-card w-full p-7 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2D211B] text-white">
            <Briefcase className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#2D211B]">
              Staff Workspace Invitation
            </h1>
            <p className="text-xs text-[#65432F]">
              Secure one-time token verification
            </p>
          </div>
        </div>

        {!token ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-start gap-2.5">
            <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
            <p>
              No invitation token was found in this link. Ask the business owner to
              generate a fresh staff invitation.
            </p>
          </div>
        ) : acceptedInfo ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-700" />
              <div>
                <p className="font-bold">
                  {acceptedInfo.already_member
                    ? "Existing Membership Preserved"
                    : "Membership Activated!"}
                </p>
                <p className="mt-1">
                  {acceptedInfo.message || (
                    <>
                      You hold the{" "}
                      <strong className="capitalize">
                        {acceptedInfo.member_role}
                      </strong>{" "}
                      role at <strong>{acceptedInfo.business_name}</strong>.
                    </>
                  )}
                </p>
              </div>
            </div>
            <Link
              href={
                acceptedInfo.member_role === "owner" ||
                acceptedInfo.member_role === "manager"
                  ? `/owner/businesses/${acceptedInfo.business_id}/dashboard`
                  : `/staff/${acceptedInfo.business_id}/dashboard`
              }
              className="flex w-full items-center justify-center rounded-xl bg-[#2D211B] py-3 text-sm font-semibold text-white hover:bg-[#65432F]"
            >
              Open Workspace
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-[#65432F] leading-relaxed">
              Accepting this invitation binds your verified RideCoffee account to the
              inviting coffee business. Your verified account email must match the email
              specified by the business owner.
            </p>

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs sm:text-sm text-rose-800">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              onClick={handleAccept}
              disabled={accepting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D211B] py-3 text-sm font-semibold text-white hover:bg-[#65432F] disabled:opacity-60"
            >
              {accepting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{accepting ? "Verifying Token..." : "Accept Staff Invitation"}</span>
            </button>

            <div className="flex items-center justify-between text-xs text-[#65432F] pt-2 border-t border-[#E4D8CA]">
              <Link
                href={`/login?next=${encodeURIComponent(
                  `/invitations/accept?token=${token}`
                )}`}
                className="font-semibold hover:underline"
              >
                Sign in with invited email
              </Link>
              <Link
                href={`/register?next=${encodeURIComponent(
                  `/invitations/accept?token=${token}`
                )}`}
                className="font-semibold text-[#A47756] hover:underline"
              >
                Create new account
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AcceptInvitationPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#65432F]">
          Verifying invitation...
        </div>
      }
    >
      <AcceptInvitationContent />
    </React.Suspense>
  );
}
