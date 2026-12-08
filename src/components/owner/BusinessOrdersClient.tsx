"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { OrderStatusBadge } from "@/components/StatusBadge";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import {
  ALLOWED_STATUS_TRANSITIONS,
  ORDER_STATUSES,
  formatCurrency,
} from "@/lib/domain";
import type { Order, OrderStatus } from "@/lib/types";

export function BusinessOrdersClient({
  businessId,
  initialOrders,
  detailBasePath,
}: {
  businessId: string;
  initialOrders: Order[];
  detailBasePath: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState<Order | null>(null);

  const refreshOrders = async () => {
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/orders?business_id=${encodeURIComponent(businessId)}`
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.orders)) {
        setOrders(data.orders);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleTransition = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ new_status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not transition order.", "error");
        return;
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                order_status: nextStatus,
                payment_status:
                  nextStatus === "Completed" ? "paid" : o.payment_status,
                inventory_deducted:
                  typeof data.result?.inventory_deducted === "boolean"
                    ? data.result.inventory_deducted
                    : o.inventory_deducted,
              }
            : o
        )
      );
      showToast(`Order moved to ${nextStatus}.`, "success");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === "ACTIVE") {
        if (["Completed", "Cancelled"].includes(o.order_status)) return false;
      } else if (statusFilter !== "ALL" && o.order_status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${o.order_number} ${o.customer?.full_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  return (
    <div className="space-y-5">
      <div className="coffee-card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter("ACTIVE")}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
              statusFilter === "ACTIVE"
                ? "bg-[#2D211B] text-white"
                : "bg-[#F4EFE8] text-[#65432F]"
            }`}
          >
            Active Queue
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("ALL")}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
              statusFilter === "ALL"
                ? "bg-[#2D211B] text-white"
                : "bg-[#F4EFE8] text-[#65432F]"
            }`}
          >
            All
          </button>
          {ORDER_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                statusFilter === st
                  ? "bg-[#2D211B] text-white"
                  : "bg-[#F4EFE8] text-[#65432F]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A47756]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Order # or customer..."
              className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#A47756]"
            />
          </div>
          <button
            type="button"
            onClick={refreshOrders}
            disabled={refreshing}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E4D8CA] bg-white px-3 py-2 text-xs font-semibold text-[#65432F] hover:bg-[#F4EFE8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="coffee-card p-10 text-center text-sm text-[#65432F]">
          No matching orders for this coffee shop.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const nextStatuses = ALLOWED_STATUS_TRANSITIONS[order.order_status] ?? [];
            const isBusy = busyId === order.id;
            return (
              <div key={order.id} className="coffee-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`${detailBasePath}/${order.id}`}
                        className="font-mono text-base font-bold text-[#2D211B] hover:underline"
                      >
                        {order.order_number}
                      </Link>
                      <OrderStatusBadge status={order.order_status} />
                      {order.inventory_deducted && (
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Inventory Deducted
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#65432F]">
                      Customer: <strong>{order.customer?.full_name ?? "Guest"}</strong>
                      {order.customer?.phone_number
                        ? ` (${order.customer.phone_number})`
                        : ""}{" "}
                      • {new Date(order.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold text-[#2D211B]">
                      {formatCurrency(Number(order.total_amount))}
                    </p>
                    <p className="text-[11px] uppercase text-[#7F6B5D]">
                      Cash on pickup ({order.payment_status})
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-[#F4EFE8]/60 p-3 space-y-1 text-xs text-[#2D211B]">
                  {(order.items ?? []).map((item) => (
                    <div key={item.id}>
                      <strong>
                        {item.quantity}× {item.product_name_snapshot}
                      </strong>{" "}
                      ({item.size_name_snapshot}, Sugar {item.sugar_level},{" "}
                      {item.ice_level})
                      {item.addons && item.addons.length > 0
                        ? ` + ${item.addons
                            .map((a) => `${a.quantity}× ${a.add_on_name_snapshot}`)
                            .join(", ")}`
                        : ""}
                    </div>
                  ))}
                  {order.customer_notes && (
                    <p className="pt-1 text-[#65432F] italic">
                      Note: &ldquo;{order.customer_notes}&rdquo;
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Link
                    href={`${detailBasePath}/${order.id}`}
                    className="text-xs font-semibold text-[#65432F] underline"
                  >
                    View details &amp; history
                  </Link>
                  <div className="flex flex-wrap gap-2">
                    {nextStatuses.map((target) => {
                      if (target === "Cancelled") {
                        return (
                          <button
                            key={target}
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmCancel(order)}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                          >
                            Cancel
                          </button>
                        );
                      }
                      return (
                        <button
                          key={target}
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTransition(order.id, target)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D211B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-50"
                        >
                          {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>Move to {target}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmCancel)}
        title={`Cancel order ${confirmCancel?.order_number ?? ""}?`}
        description="Orders can only be cancelled before drink preparation begins and ingredients are deducted. This moves the order to Cancelled."
        confirmLabel="Cancel Order"
        onCancel={() => setConfirmCancel(null)}
        onConfirm={async () => {
          if (confirmCancel) {
            await handleTransition(confirmCancel.id, "Cancelled");
          }
          setConfirmCancel(null);
        }}
      />
    </div>
  );
}
