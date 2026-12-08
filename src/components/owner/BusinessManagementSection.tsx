"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Loader2,
  PlusCircle,
  ShieldCheck,
  Store,
  UserCheck,
  XCircle,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import type {
  Business,
  BusinessMembership,
  BusinessOwnershipTransfer,
} from "@/lib/types";

interface BusinessManagementSectionProps {
  business: Business;
  eligibleMembers: BusinessMembership[];
  initialTransfers: BusinessOwnershipTransfer[];
  openOrdersCount: number;
}

export function BusinessManagementSection({
  business,
  eligibleMembers,
  initialTransfers,
  openOrdersCount,
}: BusinessManagementSectionProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [transfers, setTransfers] =
    useState<BusinessOwnershipTransfer[]>(initialTransfers);
  const activeTransfer =
    transfers.find((t) => t.status === "pending") ?? null;

  // Option 1: Transfer Ownership state
  const [selectedUserId, setSelectedUserId] = useState(
    eligibleMembers[0]?.user_id ?? ""
  );
  const [transferNotes, setTransferNotes] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("7");
  const [confirmTransferOpen, setConfirmTransferOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);

  // Option 2: Close Business state
  const [closureReason, setClosureReason] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [ackPermanent, setAckPermanent] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [closeBusy, setCloseBusy] = useState(false);

  const isClosed = business.business_status === "closed";
  const canTransferByStatus = business.business_status === "approved";

  const selectedMember = eligibleMembers.find(
    (m) => m.user_id === selectedUserId
  );

  const refreshTransferData = async () => {
    const res = await fetch(
      `/api/businesses/${business.id}/ownership-transfer`
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.transfers)) {
        setTransfers(data.transfers);
      }
    }
  };

  const handleRequestTransfer = async () => {
    if (!selectedUserId) return;
    setTransferBusy(true);
    try {
      const res = await fetch(
        `/api/businesses/${business.id}/ownership-transfer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to_user_id: selectedUserId,
            notes: transferNotes.trim() || null,
            expires_in_days: Number(expiresInDays) || 7,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error || "Could not create ownership transfer request.",
          "error"
        );
        return;
      }

      await refreshTransferData();
      setTransferNotes("");
      setConfirmTransferOpen(false);
      showToast(
        "Ownership transfer request sent! The receiving member must accept before ownership changes.",
        "success"
      );
      router.refresh();
    } catch {
      showToast("Network error sending ownership transfer request.", "error");
    } finally {
      setTransferBusy(false);
    }
  };

  const handleCancelTransfer = async () => {
    if (!activeTransfer) return;
    setTransferBusy(true);
    try {
      const res = await fetch(
        `/api/businesses/ownership-transfers/${activeTransfer.id}/respond`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cancel" }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not cancel transfer request.", "error");
        return;
      }

      await refreshTransferData();
      setConfirmCancelOpen(false);
      showToast("Pending ownership transfer cancelled.", "info");
      router.refresh();
    } catch {
      showToast("Network error cancelling transfer request.", "error");
    } finally {
      setTransferBusy(false);
    }
  };

  const handleCloseBusiness = async () => {
    setCloseBusy(true);
    try {
      const res = await fetch(`/api/businesses/${business.id}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirm_business_name: confirmName.trim(),
          acknowledge_permanent: ackPermanent,
          reason: closureReason.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not close coffee business.", "error");
        return;
      }

      setConfirmCloseOpen(false);
      showToast(
        `${business.name} has been permanently closed. Your personal RideCoffee account and history remain intact.`,
        "success"
      );

      if (data.closure?.owner_account_type === "business_owner") {
        router.push("/owner");
      } else {
        router.push("/account");
      }
      router.refresh();
    } catch {
      showToast("Network error while closing business.", "error");
    } finally {
      setCloseBusy(false);
    }
  };

  const closeFormReady =
    openOrdersCount === 0 &&
    ackPermanent &&
    confirmName.trim().toLowerCase() === business.name.trim().toLowerCase();

  return (
    <section id="business-management" className="space-y-6 pt-2">
      <div className="border-t border-[#E4D8CA] pt-6">
        <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
          Lifecycle &amp; Account Continuity
        </span>
        <h2 className="mt-1 font-display text-2xl font-bold text-[#2D211B]">
          Business Management
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-[#65432F] leading-relaxed">
          Retire from this business by transferring ownership or permanently
          closing it, or register another coffee business using your same
          RideCoffee account.
        </p>
      </div>

      {/* Personal & Customer Account Protection Notice */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700 mt-0.5" />
        <div className="text-xs text-emerald-950 space-y-1">
          <p className="font-bold">
            Your RideCoffee personal account &amp; customer access are always protected
          </p>
          <p className="leading-relaxed">
            Retiring from or closing a shop never deletes your login account,
            personal profile, customer order history, unlocked profile borders, or
            any other coffee businesses you own or work at.
          </p>
        </div>
      </div>

      {isClosed ? (
        <div className="coffee-card border-stone-300 bg-stone-50 p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-stone-900">
            <Archive className="h-5 w-5 text-stone-700" />
            <h3 className="font-display text-lg font-bold">
              This Coffee Business Is Permanently Closed
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-[#65432F] leading-relaxed">
            Closed{" "}
            {business.closed_at
              ? `on ${new Date(business.closed_at).toLocaleString()}`
              : "permanently"}
            . Public directory discovery, new pickup orders, staff operations,
            and catalog/settings mutations are disabled. Historical orders,
            inventory logs, and sales reports remain preserved for archive lookup.
          </p>
          {business.closure_reason && (
            <p className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs text-stone-800">
              <strong>Recorded closure reason:</strong> {business.closure_reason}
            </p>
          )}
        </div>
      ) : (
        /* A. Retire from Current Business */
        <div className="coffee-card p-6 sm:p-7 space-y-6">
          <div>
            <h3 className="font-display text-xl font-bold text-[#2D211B]">
              A. Retire from Current Business
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-[#65432F]">
              Active coffee businesses cannot be abandoned unilaterally. Choose one
              of the two authorized paths below:
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* Option 1: Transfer Ownership */}
            <div className="rounded-2xl border border-[#E4D8CA] bg-[#F4EFE8]/45 p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2D211B] text-[#F4EFE8]">
                    <ArrowRightLeft className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#A47756]">
                      Option 1
                    </span>
                    <h4 className="font-display text-lg font-bold text-[#2D211B]">
                      Transfer Ownership
                    </h4>
                    <p className="text-xs text-[#65432F] mt-0.5 leading-relaxed">
                      Hand over ownership to an eligible existing team member. All
                      menu items, orders, inventory, events, promotions, and
                      rewards stay intact, and transfer completes only after the
                      receiving owner accepts.
                    </p>
                  </div>
                </div>

                {activeTransfer ? (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-900">
                        <Clock className="h-4 w-4" /> Pending Transfer Acceptance
                      </span>
                      <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                        Awaiting Acceptance
                      </span>
                    </div>
                    <div className="text-xs text-amber-950 space-y-1">
                      <p>
                        <strong>Designated New Owner:</strong>{" "}
                        {activeTransfer.to_user?.full_name ?? "Team Member"} (
                        {activeTransfer.to_user?.email})
                      </p>
                      <p>
                        <strong>Expires:</strong>{" "}
                        {new Date(activeTransfer.expires_at).toLocaleString()}
                      </p>
                      {activeTransfer.notes && (
                        <p>
                          <strong>Note:</strong> {activeTransfer.notes}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={transferBusy}
                      onClick={() => setConfirmCancelOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel Pending Transfer
                    </button>
                  </div>
                ) : !canTransferByStatus ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                    Ownership transfer is only available when the business status is{" "}
                    <strong>approved</strong> (current status:{" "}
                    <strong className="capitalize">{business.business_status}</strong>).
                  </div>
                ) : eligibleMembers.length === 0 ? (
                  <div className="rounded-xl border border-[#E4D8CA] bg-white p-4 space-y-2 text-xs text-[#65432F]">
                    <p className="font-bold text-[#2D211B]">
                      No eligible team members to transfer to
                    </p>
                    <p className="leading-relaxed">
                      You are currently the sole active member of{" "}
                      <strong>{business.name}</strong>. Because a sole owner cannot
                      abandon an active business, either invite and onboard a team
                      member first or use <strong>Option 2: Close Business</strong>.
                    </p>
                    <Link
                      href={`/owner/businesses/${business.id}/staff`}
                      className="inline-flex items-center gap-1 font-semibold text-[#A47756] hover:text-[#2D211B]"
                    >
                      Go to Staff &amp; Invites <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#65432F]">
                        Eligible Business Member *
                      </label>
                      <select
                        value={selectedUserId}
                        onChange={(e) => setSelectedUserId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-[#A47756]"
                      >
                        {eligibleMembers.map((member) => (
                          <option key={member.id} value={member.user_id}>
                            {member.user?.full_name ?? "Member"} (
                            {member.user?.email}) — {member.member_role}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-[#65432F]">
                          Handover Note (Optional)
                        </label>
                        <input
                          type="text"
                          maxLength={500}
                          value={transferNotes}
                          onChange={(e) => setTransferNotes(e.target.value)}
                          placeholder="e.g., Passing daily shop ownership to lead manager"
                          className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3 py-2 text-xs outline-none focus:border-[#A47756]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#65432F]">
                          Expires In
                        </label>
                        <select
                          value={expiresInDays}
                          onChange={(e) => setExpiresInDays(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3 py-2 text-xs outline-none focus:border-[#A47756]"
                        >
                          <option value="3">3 days</option>
                          <option value="7">7 days</option>
                          <option value="14">14 days</option>
                          <option value="30">30 days</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!selectedUserId || transferBusy}
                      onClick={() => setConfirmTransferOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-50"
                    >
                      {transferBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserCheck className="h-4 w-4" />
                      )}
                      <span>Request Ownership Transfer</span>
                    </button>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-[#7F6B5D] border-t border-[#E4D8CA] pt-3">
                Once accepted by the receiving member, they gain full owner control
                and your workspace access to this business is retired.
              </p>
            </div>

            {/* Option 2: Close Business */}
            <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-700 text-white">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                      Option 2
                    </span>
                    <h4 className="font-display text-lg font-bold text-[#2D211B]">
                      Close Business Permanently
                    </h4>
                    <p className="text-xs text-[#65432F] mt-0.5 leading-relaxed">
                      Authorized non-destructive shutdown for businesses retiring
                      from service without transferring to a new owner.
                    </p>
                  </div>
                </div>

                <ul className="rounded-xl border border-rose-200 bg-white/90 p-3.5 space-y-1.5 text-xs text-rose-950 list-disc pl-6">
                  <li>
                    Stops all new customer orders and hides the storefront from the
                    public directory.
                  </li>
                  <li>
                    Revokes pending staff invites and removes active staff workspace
                    access.
                  </li>
                  <li>
                    Preserves historical orders, inventory logs, and financial
                    reports in read-only archive mode (no records are deleted).
                  </li>
                </ul>

                {openOrdersCount > 0 && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                    <span>
                      <strong>
                        {openOrdersCount} active pickup order
                        {openOrdersCount === 1 ? "" : "s"}
                      </strong>{" "}
                      currently open. Complete or cancel all Pending, Accepted,
                      Preparing, and Ready orders before closing this business.
                    </span>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#65432F]">
                      Closure Reason (Optional Audit Note)
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      value={closureReason}
                      onChange={(e) => setClosureReason(e.target.value)}
                      placeholder="e.g., Seasonal pop-up ended / shop retired"
                      className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3 py-2 text-xs outline-none focus:border-rose-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#65432F]">
                      Type <strong>{business.name}</strong> to confirm closure *
                    </label>
                    <input
                      type="text"
                      value={confirmName}
                      onChange={(e) => setConfirmName(e.target.value)}
                      placeholder={business.name}
                      className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3 py-2 text-xs outline-none focus:border-rose-400"
                    />
                  </div>

                  <label className="flex items-start gap-2 text-xs text-[#2D211B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ackPermanent}
                      onChange={(e) => setAckPermanent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-rose-700"
                    />
                    <span>
                      I understand that closing <strong>{business.name}</strong>{" "}
                      permanently blocks new orders and edits, while preserving my
                      personal RideCoffee customer account and historical records.
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={!closeFormReady || closeBusy}
                    onClick={() => setConfirmCloseOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                  >
                    {closeBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                    <span>Close Business Permanently</span>
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-[#7F6B5D] border-t border-rose-200 pt-3">
                No personal account data, customer orders, rewards, or other shops are
                deleted.
              </p>
            </div>
          </div>

          {/* Ownership Transfer Audit History */}
          {transfers.length > 0 && (
            <div className="border-t border-[#E4D8CA] pt-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#7F6B5D]">
                Ownership Transfer History ({transfers.length})
              </h4>
              <div className="divide-y divide-[#E4D8CA] rounded-xl border border-[#E4D8CA] bg-white">
                {transfers.map((tr) => (
                  <div
                    key={tr.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#2D211B]">
                        {tr.from_owner?.full_name ?? "Previous Owner"} →{" "}
                        {tr.to_user?.full_name ?? "Recipient"} (
                        {tr.to_user?.email})
                      </p>
                      <p className="text-[#7F6B5D]">
                        Requested {new Date(tr.requested_at).toLocaleString()}
                        {tr.responded_at
                          ? ` • Updated ${new Date(tr.responded_at).toLocaleString()}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                        tr.status === "accepted"
                          ? "bg-emerald-50 text-emerald-800"
                          : tr.status === "pending"
                          ? "bg-amber-50 text-amber-800"
                          : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {tr.status === "accepted" && (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {tr.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* B. Register Another Business */}
      <div className="coffee-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F4EFE8] text-[#65432F]">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#2D211B]">
              B. Register Another Business
            </h3>
            <p className="mt-0.5 text-xs sm:text-sm text-[#65432F] leading-relaxed max-w-2xl">
              Launch a separate coffee shop or stall under your existing RideCoffee
              account with its own independent catalog, inventory, orders, and
              staff. New businesses activate immediately with a live storefront.
            </p>
          </div>
        </div>

        <Link
          href="/owner/onboarding"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-3 text-xs font-semibold text-white hover:bg-[#65432F]"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Register Another Business</span>
        </Link>
      </div>

      {/* Confirm Transfer Dialog */}
      <ConfirmDialog
        open={confirmTransferOpen}
        title={`Transfer "${business.name}" to ${selectedMember?.user?.full_name ?? "selected member"}?`}
        description="This sends an ownership transfer request. Ownership changes ONLY after the selected member explicitly accepts. Products, orders, inventory, events, and rewards remain preserved."
        confirmLabel="Send Transfer Request"
        loading={transferBusy}
        onCancel={() => setConfirmTransferOpen(false)}
        onConfirm={() => void handleRequestTransfer()}
      />

      {/* Confirm Cancel Transfer Dialog */}
      <ConfirmDialog
        open={confirmCancelOpen}
        title="Cancel pending ownership transfer?"
        description="The receiving member will no longer be able to accept this request, and you will remain the Business Owner."
        confirmLabel="Cancel Transfer"
        loading={transferBusy}
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={() => void handleCancelTransfer()}
      />

      {/* Final Permanent Closure Confirmation Dialog */}
      <ConfirmDialog
        open={confirmCloseOpen}
        title={`Permanently close "${business.name}"?`}
        description="This action cannot be undone. New customer orders and workspace edits will be permanently blocked, staff access will end, and historical records will stay preserved in read-only archive mode. Your personal RideCoffee account and customer history remain safe."
        confirmLabel="Permanently Close Business"
        loading={closeBusy}
        onCancel={() => setConfirmCloseOpen(false)}
        onConfirm={() => void handleCloseBusiness()}
      />
    </section>
  );
}
