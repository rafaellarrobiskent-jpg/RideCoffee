import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Coffee, Flame } from "lucide-react";
import { requireBusinessAccess } from "@/lib/auth";
import { getIncomingPendingOwnershipTransfers } from "@/lib/queries";
import { StaffWorkspaceShell } from "@/components/staff/StaffWorkspaceShell";
import { OrderStatusBadge } from "@/components/StatusBadge";
import { PendingOwnershipTransfersBanner } from "@/components/PendingOwnershipTransfersBanner";
import { formatCurrency } from "@/lib/domain";
import type { Order, Product } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function StaffBusinessDashboardPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { userId, supabase, business, memberRole } = await requireBusinessAccess(
    businessId,
    ["owner", "manager", "barista", "staff"],
    `/staff/${businessId}/dashboard`
  );

  const [ordersRes, productsRes, incomingTransfers] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "*, customer:profiles!orders_customer_id_fkey(id, full_name, phone_number), items:order_items(*)"
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("products")
      .select("id, name, is_available, category:categories(name)")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
    getIncomingPendingOwnershipTransfers(userId),
  ]);

  const orders = (ordersRes.data ?? []) as Order[];
  const products = (productsRes.data ?? []) as unknown as Product[];

  const pendingCount = orders.filter((o) => o.order_status === "Pending").length;
  const acceptedCount = orders.filter((o) => o.order_status === "Accepted").length;
  const preparingCount = orders.filter((o) => o.order_status === "Preparing").length;
  const readyCount = orders.filter((o) => o.order_status === "Ready for Pickup").length;

  const activeQueue = orders.filter((o) =>
    ["Pending", "Accepted", "Preparing", "Ready for Pickup"].includes(o.order_status)
  );

  return (
    <StaffWorkspaceShell
      business={business}
      memberRole={memberRole}
      activeTab="dashboard"
    >
      <PendingOwnershipTransfersBanner initialTransfers={incomingTransfers} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="coffee-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#7F6B5D]">
            <span>Pending</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-[#2D211B]">
            {pendingCount}
          </p>
        </div>

        <div className="coffee-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#7F6B5D]">
            <span>Accepted</span>
            <CheckCircle2 className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-[#2D211B]">
            {acceptedCount}
          </p>
        </div>

        <div className="coffee-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#7F6B5D]">
            <span>Preparing</span>
            <Flame className="h-4 w-4 text-[#A47756]" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-[#2D211B]">
            {preparingCount}
          </p>
        </div>

        <div className="coffee-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#7F6B5D]">
            <span>Ready for Pickup</span>
            <Coffee className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-[#2D211B]">
            {readyCount}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 coffee-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#2D211B]">
              Incoming Pickup Queue ({activeQueue.length})
            </h2>
            <Link
              href={`/staff/${businessId}/orders`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#A47756]"
            >
              Process orders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {activeQueue.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#65432F]">
              No active orders waiting at this counter.
            </p>
          ) : (
            <div className="divide-y divide-[#E4D8CA]">
              {activeQueue.slice(0, 8).map((order) => (
                <Link
                  key={order.id}
                  href={`/staff/${businessId}/orders/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 px-2 rounded-xl hover:bg-[#F4EFE8]/60"
                >
                  <div>
                    <p className="font-mono text-sm font-bold text-[#2D211B]">
                      {order.order_number}
                    </p>
                    <p className="text-xs text-[#65432F]">
                      {order.customer?.full_name ?? "Customer"} •{" "}
                      {(order.items ?? []).reduce((s, i) => s + i.quantity, 0)} cup(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <OrderStatusBadge status={order.order_status} />
                    <span className="text-sm font-bold text-[#2D211B]">
                      {formatCurrency(Number(order.total_amount))}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 coffee-card p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            Drink Availability
          </h2>
          {products.length === 0 ? (
            <p className="text-xs text-[#65432F]">
              No products created for this shop yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E4D8CA] max-h-96 overflow-y-auto">
              {products.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs sm:text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#2D211B]">{p.name}</p>
                    <p className="text-[11px] text-[#7F6B5D]">
                      {p.category?.name ?? "Coffee"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      p.is_available
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-rose-50 text-rose-800 border border-rose-200"
                    }`}
                  >
                    {p.is_available ? "Available" : "Unavailable"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </StaffWorkspaceShell>
  );
}
