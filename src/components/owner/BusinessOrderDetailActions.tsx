"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { ALLOWED_STATUS_TRANSITIONS } from "@/lib/domain";
import type { Order, OrderStatus } from "@/lib/types";

export function BusinessOrderDetailActions({
  order,
  readOnly = false,
}: {
  order: Order;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (readOnly) {
    return (
      <p className="text-xs text-[#7F6B5D] italic">
        Order actions are disabled because this business is permanently closed.
      </p>
    );
  }

  const nextStatuses = ALLOWED_STATUS_TRANSITIONS[order.order_status] ?? [];
  if (nextStatuses.length === 0) {
    return (
      <p className="text-xs text-[#7F6B5D] italic">
        Order is in terminal status ({order.order_status}).
      </p>
    );
  }

  const transitionTo = async (nextStatus: OrderStatus) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          new_status: nextStatus,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not transition order.", "error");
        return;
      }
      showToast(`Order moved to ${nextStatus}.`, "success");
      setNotes("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#E4D8CA] bg-[#F4EFE8]/50 p-5">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]">
          Status Change Note (Optional)
        </label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g., Freshly brewed and waiting at counter"
          className="mt-1.5 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
        />
      </div>

      <div className="flex flex-wrap gap-2.5">
        {nextStatuses.map((target) => {
          if (target === "Cancelled") {
            return (
              <button
                key={target}
                type="button"
                disabled={busy}
                onClick={() => setConfirmCancel(true)}
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
              >
                Cancel Order
              </button>
            );
          }

          return (
            <button
              key={target}
              type="button"
              disabled={busy}
              onClick={() => transitionTo(target)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-50"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {target === "Preparing"
                  ? "Move to Preparing (Deduct Inventory)"
                  : `Move to ${target}`}
              </span>
            </button>
          );
        })}
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this order?"
        description="Orders can only be cancelled before drink preparation begins and ingredients are deducted. This moves the order to Cancelled."
        confirmLabel="Confirm Cancellation"
        loading={busy}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={async () => {
          await transitionTo("Cancelled");
          setConfirmCancel(false);
        }}
      />
    </div>
  );
}
