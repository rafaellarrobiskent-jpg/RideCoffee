"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search, ShoppingBag } from "lucide-react";
import { OrderStatusBadge } from "./StatusBadge";
import { ORDER_STATUSES, formatCurrency } from "@/lib/domain";
import type { Order } from "@/lib/types";

export function CustomerOrdersClient({ orders }: { orders: Order[] }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "ALL" && o.order_status !== statusFilter) return false;
      if (q) {
        const hay = `${o.order_number} ${o.business?.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="coffee-card p-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-7">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by order # or coffee shop name..."
            className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#A47756]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:col-span-5 rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
        >
          <option value="ALL">All Order Statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="coffee-card p-12 text-center space-y-3">
          <ShoppingBag className="mx-auto h-10 w-10 text-[#A47756]" />
          <h3 className="font-display text-lg font-bold text-[#2D211B]">
            No matching orders
          </h3>
          <p className="text-sm text-[#65432F]">
            {orders.length === 0
              ? "Browse registered coffee businesses to place your first pickup order."
              : "Try adjusting your order search or status filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => (
            <Link
              key={order.id}
              href={`/account/orders/${order.id}`}
              className="coffee-card coffee-card-hover block p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-[#A47756]">
                    {order.business?.name ?? "Coffee Shop"}
                  </span>
                  <p className="font-mono text-base font-bold text-[#2D211B]">
                    {order.order_number}
                  </p>
                  <p className="text-xs text-[#7F6B5D]">
                    Placed {new Date(order.created_at).toLocaleString()} • Cash upon
                    Pickup
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <OrderStatusBadge status={order.order_status} />
                  <span className="text-base font-bold text-[#2D211B]">
                    {formatCurrency(Number(order.total_amount))}
                  </span>
                </div>
              </div>

              {order.items && order.items.length > 0 && (
                <div className="border-t border-[#E4D8CA] pt-2.5 flex flex-wrap gap-2 text-xs text-[#65432F]">
                  {order.items.map((item) => (
                    <span
                      key={item.id}
                      className="rounded-lg bg-[#F4EFE8] px-2.5 py-1"
                    >
                      {item.quantity}× {item.product_name_snapshot} (
                      {item.size_name_snapshot})
                    </span>
                  ))}
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
