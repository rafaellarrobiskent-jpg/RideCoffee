"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Check, Copy, Loader2, MailPlus, Trash2 } from "lucide-react";
import { AvatarWithBorder } from "@/components/AvatarWithBorder";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import type { BusinessMembership, MemberRole, StaffInvitation } from "@/lib/types";

export function BusinessStaffClient({
  businessId,
  currentMemberRole = "owner",
  readOnly = false,
  initialMembers,
  initialInvitations,
}: {
  businessId: string;
  currentMemberRole?: MemberRole;
  readOnly?: boolean;
  initialMembers: BusinessMembership[];
  initialInvitations: StaffInvitation[];
}) {
  const isOwner = currentMemberRole === "owner";
  const router = useRouter();
  const { showToast } = useToast();

  const [members, setMembers] = useState<BusinessMembership[]>(initialMembers);
  const [invitations, setInvitations] =
    useState<StaffInvitation[]>(initialInvitations);

  const [invitedEmail, setInvitedEmail] = useState("");
  const [invitedRole, setInvitedRole] =
    useState<Exclude<MemberRole, "owner">>("barista");
  const [expiresInDays, setExpiresInDays] = useState("7");
  const [sending, setSending] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState<StaffInvitation | null>(null);
  const [removeMemberTarget, setRemoveMemberTarget] =
    useState<BusinessMembership | null>(null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setSending(true);
    setGeneratedLink(null);
    setCopied(false);

    try {
      const res = await fetch(`/api/businesses/${businessId}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invited_email: invitedEmail.trim(),
          invited_role: invitedRole,
          expires_in_days: Number(expiresInDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not generate invitation.", "error");
        return;
      }

      setInvitations((prev) => [data.invitation, ...prev]);
      setGeneratedLink(data.inviteUrl);
      setInvitedEmail("");
      showToast("Secure one-time staff invitation created!", "success");
      router.refresh();
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedLink) return;
    await navigator.clipboard.writeText(generatedLink);
    setCopied(true);
    showToast("Invitation link copied to clipboard!", "info");
  };

  const handleRevoke = async () => {
    if (!revokeTarget || readOnly) return;
    const res = await fetch(
      `/api/businesses/${businessId}/invitations/${revokeTarget.id}`,
      { method: "PATCH" }
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not revoke invitation.", "error");
    } else {
      setInvitations((prev) =>
        prev.map((inv) => (inv.id === revokeTarget.id ? data.invitation : inv))
      );
      showToast("Invitation revoked.", "info");
      router.refresh();
    }
    setRevokeTarget(null);
  };

  const handleRoleChange = async (
    membershipId: string,
    memberRole: Exclude<MemberRole, "owner">
  ) => {
    if (readOnly) return;
    const res = await fetch(
      `/api/businesses/${businessId}/members/${membershipId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ member_role: memberRole }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to update role.", "error");
      return;
    }
    setMembers((prev) =>
      prev.map((m) => (m.id === membershipId ? { ...m, member_role: memberRole } : m))
    );
    showToast("Staff member role updated!", "success");
    router.refresh();
  };

  const handleRemoveMember = async () => {
    if (!removeMemberTarget || readOnly) return;
    const res = await fetch(
      `/api/businesses/${businessId}/members/${removeMemberTarget.id}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to remove member.", "error");
    } else {
      setMembers((prev) => prev.filter((m) => m.id !== removeMemberTarget.id));
      showToast("Staff membership removed.", "info");
      router.refresh();
    }
    setRemoveMemberTarget(null);
  };

  return (
    <div className="space-y-8">
      {/* Invitation Builder */}
      {readOnly ? (
        <div className="coffee-card border-stone-300 bg-stone-50 p-6 text-xs sm:text-sm text-[#65432F]">
          <strong className="text-[#2D211B]">Read-Only Staff Archive:</strong>{" "}
          Sending new invitations, revoking invitations, changing roles, and
          removing members are disabled because this coffee business is permanently
          closed.
        </div>
      ) : (
        <form onSubmit={handleInvite} className="coffee-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            Invite Staff Member by Email
          </h2>
          <p className="text-xs text-[#65432F] leading-relaxed">
            Generates an unpredictable one-time invitation link. Only the SHA-256 hash
            is stored in PostgreSQL, and the invited user&apos;s verified account email
            must match before membership is activated.
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#65432F]">
                Staff Email Address *
              </label>
              <input
                type="email"
                required
                value={invitedEmail}
                onChange={(e) => setInvitedEmail(e.target.value)}
                placeholder="barista@example.com"
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#65432F]">
                Assigned Role *
              </label>
              <select
                value={invitedRole}
                onChange={(e) =>
                  setInvitedRole(e.target.value as Exclude<MemberRole, "owner">)
                }
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
              >
                <option value="barista">Barista (Orders)</option>
                <option value="staff">Staff (Orders)</option>
                {isOwner && (
                  <option value="manager">Manager (Catalog, Inventory &amp; Orders)</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#65432F]">
                Expires In (Days)
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-60"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <MailPlus className="h-4 w-4" />
            )}
            <span>Generate One-Time Invite Link</span>
          </button>

          {generatedLink && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-2">
              <p className="text-xs font-bold text-emerald-900">
                One-Time Invitation Link Ready (Send directly to the invited staff member):
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 break-all rounded-lg bg-white px-3 py-2 text-xs text-[#2D211B] border border-emerald-200">
                  {generatedLink}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? "Copied" : "Copy Link"}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Active Business Members */}
      <div className="coffee-card p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#2D211B]">
          Active Team Members ({members.length})
        </h2>
        <div className="divide-y divide-[#E4D8CA]">
          {members.map((m) => (
            <div
              key={m.id}
              className="py-3.5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <AvatarWithBorder
                  avatarUrl={m.user?.avatar_url}
                  fullName={m.user?.full_name}
                  size="sm"
                />
                <div>
                  <p className="text-sm font-bold text-[#2D211B]">
                    {m.user?.full_name ?? "Team Member"}
                  </p>
                  <p className="text-xs text-[#7F6B5D]">{m.user?.email}</p>
                </div>
              </div>

              {m.member_role === "owner" ? (
                <span className="rounded-full bg-[#2D211B] px-3 py-1 text-xs font-semibold text-white">
                  Owner
                </span>
              ) : readOnly || (!isOwner && m.member_role === "manager") ? (
                <span className="rounded-full bg-[#F4EFE8] px-3 py-1 text-xs font-semibold text-[#65432F] capitalize">
                  {m.member_role}
                </span>
              ) : (
                <div className="flex items-center gap-2">
                  <select
                    value={m.member_role}
                    onChange={(e) =>
                      handleRoleChange(
                        m.id,
                        e.target.value as Exclude<MemberRole, "owner">
                      )
                    }
                    className="rounded-xl border border-[#E4D8CA] bg-white px-2.5 py-1.5 text-xs font-semibold capitalize"
                  >
                    <option value="barista">barista</option>
                    <option value="staff">staff</option>
                    {isOwner && <option value="manager">manager</option>}
                  </select>
                  <button
                    type="button"
                    onClick={() => setRemoveMemberTarget(m)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Invitations History */}
      <div className="coffee-card p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#2D211B]">
          Staff Invitations ({invitations.length})
        </h2>
        {invitations.length === 0 ? (
          <p className="text-xs text-[#65432F]">No invitations sent yet.</p>
        ) : (
          <div className="divide-y divide-[#E4D8CA]">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#2D211B]">
                    {inv.invited_email}{" "}
                    <span className="capitalize text-[#A47756]">
                      ({inv.invited_role})
                    </span>
                  </p>
                  <p className="text-[#7F6B5D]">
                    Expires {new Date(inv.expires_at).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                      inv.status === "accepted"
                        ? "bg-emerald-50 text-emerald-800"
                        : inv.status === "pending"
                        ? "bg-amber-50 text-amber-800"
                        : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {inv.status}
                  </span>
                  {!readOnly && inv.status === "pending" && (isOwner || inv.invited_role !== "manager") && (
                    <button
                      type="button"
                      onClick={() => setRevokeTarget(inv)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1 text-rose-700 hover:bg-rose-50 font-semibold"
                    >
                      <Ban className="h-3.5 w-3.5" /> Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke pending invitation?"
        description={`The invite link for ${revokeTarget?.invited_email ?? ""} will immediately stop working.`}
        confirmLabel="Revoke Invite"
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleRevoke}
      />

      <ConfirmDialog
        open={Boolean(removeMemberTarget)}
        title={`Remove ${removeMemberTarget?.user?.full_name ?? "staff member"}?`}
        description="They will immediately lose access to this coffee shop workspace."
        confirmLabel="Remove Member"
        onCancel={() => setRemoveMemberTarget(null)}
        onConfirm={handleRemoveMember}
      />
    </div>
  );
}
