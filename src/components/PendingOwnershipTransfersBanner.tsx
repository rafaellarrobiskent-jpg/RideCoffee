"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, CheckCircle2, Clock, Store, XCircle } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import type { BusinessOwnershipTransfer } from "@/lib/types";

export function PendingOwnershipTransfersBanner({
  initialTransfers,
}: {
  initialTransfers: BusinessOwnershipTransfer[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [transfers, setTransfers] =
    useState<BusinessOwnershipTransfer[]>(initialTransfers);
  const [confirmTarget, setConfirmTarget] = useState<{
    transfer: BusinessOwnershipTransfer;
    action: "accept" | "decline";
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (transfers.length === 0) {
    return null;
  }

  const respond = async (
    transfer: BusinessOwnershipTransfer,
    action: "accept" | "decline"
  ) => {
    setBusyId(transfer.id);
    try {
      const res = await fetch(
        `/api/businesses/ownership-transfers/${transfer.id}/respond`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not process ownership transfer.", "error");
        return;
      }

      setTransfers((prev) => prev.filter((item) => item.id !== transfer.id));
      if (action === "accept") {
        showToast(
          `You are now the Business Owner of ${transfer.business?.name ?? "this coffee shop"}!`,
          "success"
        );
        router.push(`/owner/businesses/${transfer.business_id}/dashboard`);
        router.refresh();
      } else {
        showToast("Ownership transfer declined.", "info");
        router.refresh();
      }
    } catch {
      showToast("Network error processing ownership transfer.", "error");
    } finally {
      setBusyId(null);
      setConfirmTarget(null);
    }
  };

  return (
    <div className="space-y-3">
      {transfers.map((transfer) => {
        const isBusy = busyId === transfer.id;
        return (
          <div
            key={transfer.id}
            className="coffee-card border-2 border-[#A47756] bg-amber-50/70 p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2D211B] text-[#F4EFE8]">
                  <ArrowRightLeft className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-950">
                    Pending Ownership Transfer
                  </span>
                  <h2 className="font-display text-lg font-bold text-[#2D211B]">
                    Accept Ownership of{" "}
                    {transfer.business?.name ?? "Coffee Business"}?
                  </h2>
                  <p className="text-xs sm:text-sm text-[#65432F] leading-relaxed">
                    <strong>{transfer.from_owner?.full_name ?? "The current owner"}</strong>{" "}
                    ({transfer.from_owner?.email}) wants to transfer full business
                    ownership to your RideCoffee account. Existing products,
                    orders, inventory, events, and rewards remain intact.
                  </p>
                  {transfer.notes && (
                    <p className="rounded-xl border border-amber-200 bg-white/80 px-3 py-2 text-xs text-[#2D211B]">
                      <strong>Handover note:</strong> {transfer.notes}
                    </p>
                  )}
                  <p className="inline-flex items-center gap-1 text-[11px] text-[#7F6B5D]">
                    <Clock className="h-3.5 w-3.5" />
                    Request expires{" "}
                    {new Date(transfer.expires_at).toLocaleString()}
                  </p>
                </div>
              </div>

              {transfer.business?.logo_url ? (
                <img
                  src={transfer.business.logo_url}
                  alt={transfer.business.name}
                  className="h-12 w-12 rounded-xl object-cover border border-[#E4D8CA]"
                />
              ) : (
                <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl border border-[#E4D8CA] bg-white text-[#65432F]">
                  <Store className="h-5 w-5" />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-amber-200 pt-3">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmTarget({ transfer, action: "decline" })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" />
                Decline Transfer
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmTarget({ transfer, action: "accept" })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D211B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Accept Ownership
              </button>
            </div>
          </div>
        );
      })}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.action === "accept"
            ? `Accept ownership of "${confirmTarget?.transfer.business?.name ?? "this business"}"?`
            : `Decline ownership of "${confirmTarget?.transfer.business?.name ?? "this business"}"?`
        }
        description={
          confirmTarget?.action === "accept"
            ? "Once accepted, you immediately become the sole Business Owner with full catalog, staff, order, and settings control, and the outgoing owner retires from this business. Your personal customer orders and collected borders remain unaffected."
            : "The current owner will keep ownership of the coffee business, and your existing team role remains unchanged."
        }
        confirmLabel={
          confirmTarget?.action === "accept"
            ? "Confirm & Accept Ownership"
            : "Decline Transfer"
        }
        loading={Boolean(busyId)}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => {
          if (confirmTarget) {
            void respond(confirmTarget.transfer, confirmTarget.action);
          }
        }}
      />
    </div>
  );
}
