import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { requireBusinessAccess } from "@/lib/auth";
import {
  getBusinessDashboardData,
  getIncomingPendingOwnershipTransfers,
} from "@/lib/queries";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { OrderStatusBadge } from "@/components/StatusBadge";
import { PendingOwnershipTransfersBanner } from "@/components/PendingOwnershipTransfersBanner";
import { formatCurrency } from "@/lib/domain";

export const dynamic = "force-dynamic";

export default async function BusinessDashboardPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { userId, business, memberRole } = await requireBusinessAccess(
    businessId,
    ["owner", "manager"],
    `/owner/businesses/${businessId}/dashboard`
  );

  const [{ summary, bestSellers, recentOrders, lowStock, dailySeries }, incomingTransfers] =
    await Promise.all([
      getBusinessDashboardData(businessId),
      getIncomingPendingOwnershipTransfers(userId),
    ]);

  const maxDailySale = Math.max(1, ...dailySeries.map((d) => d.sales));
  const statusDist = [
    { label: "Pending", count: summary.pending_orders, color: "bg-amber-500" },
    { label: "Accepted", count: summary.accepted_orders, color: "bg-sky-500" },
    { label: "Preparing", count: summary.preparing_orders, color: "bg-[#A47756]" },
    { label: "Ready for Pickup", count: summary.ready_orders, color: "bg-indigo-500" },
    { label: "Completed", count: summary.completed_orders, color: "bg-emerald-600" },
    { label: "Cancelled", count: summary.cancelled_orders, color: "bg-rose-500" },
  ];
  const distTotal = Math.max(
    1,
    statusDist.reduce((s, x) => s + Number(x.count), 0)
  );

  return (
    <OwnerShell
      business={business}
      title="Business Dashboard"
      subtitle="Scoped live KPIs from business_sales_summary and business_best_selling_products SQL views."
    >
      <PendingOwnershipTransfersBanner initialTransfers={incomingTransfers} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="coffee-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#7F6B5D]">
            <span>Completed Sales</span>
            <DollarSign className="h-4 w-4 text-[#A47756]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#2D211B]">
            {formatCurrency(Number(summary.total_sales))}
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-medium">
            Today: {formatCurrency(Number(summary.todays_sales))}
          </p>
          <p className="mt-0.5 text-[11px] text-[#7F6B5D]">
            Active Pipeline: {formatCurrency(Number(summary.active_pipeline_order_value ?? 0))}
          </p>
        </div>

        <div className="coffee-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#7F6B5D]">
            <span>Total Orders</span>
            <ShoppingBag className="h-4 w-4 text-[#A47756]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#2D211B]">
            {summary.total_orders}
          </p>
          <p className="mt-1 text-xs text-[#65432F]">
            Today: {summary.todays_orders}
          </p>
        </div>

        <div className="coffee-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#7F6B5D]">
            <span>Pending / Completed</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#2D211B]">
            {summary.pending_orders} / {summary.completed_orders}
          </p>
          <p className="mt-1 text-xs text-[#65432F] inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Ready: {summary.ready_orders}
          </p>
        </div>

        <div className="coffee-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#7F6B5D]">
            <span>Low-Stock Alerts</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                summary.low_stock_ingredients > 0 ? "text-rose-600" : "text-emerald-600"
              }`}
            />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#2D211B]">
            {summary.low_stock_ingredients}
          </p>
          <Link
            href={`/owner/businesses/${businessId}/inventory`}
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#A47756] hover:text-[#2D211B]"
          >
            Check inventory <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 coffee-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#A47756]" />
              <h2 className="font-display text-lg font-bold text-[#2D211B]">
                14-Day Sales Trend
              </h2>
            </div>
            <span className="text-xs text-[#7F6B5D]">Excludes cancelled</span>
          </div>
          <div className="grid grid-cols-7 sm:grid-cols-14 items-end gap-1.5 h-44 pt-4">
            {dailySeries.map((day) => {
              const pct = Math.max(
                day.sales > 0 ? 10 : 3,
                Math.round((day.sales / maxDailySale) * 100)
              );
              return (
                <div
                  key={day.label}
                  className="flex flex-col items-center justify-end h-full group"
                  title={`${day.label}: ${formatCurrency(day.sales)}`}
                >
                  <div
                    style={{ height: `${pct}%` }}
                    className={`w-full rounded-t-md ${
                      day.sales > 0
                        ? "bg-[#A47756] group-hover:bg-[#2D211B]"
                        : "bg-[#EBE3D7]"
                    }`}
                  />
                  <span className="mt-1.5 text-[9px] text-[#7F6B5D]">
                    {day.label.split(" ")[1]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 coffee-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            Order Status Breakdown
          </h2>
          <div className="space-y-3">
            {statusDist.map((item) => {
              const pct = Math.round((Number(item.count) / distTotal) * 100);
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium text-[#2D211B]">
                    <span>{item.label}</span>
                    <span>
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#F4EFE8] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full ${item.color}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 coffee-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            Popular Drinks
          </h2>
          {bestSellers.length === 0 ? (
            <p className="text-xs text-[#65432F]">No orders placed yet for this shop.</p>
          ) : (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-[#E4D8CA] text-[11px] uppercase text-[#7F6B5D]">
                <tr>
                  <th className="pb-2">Drink</th>
                  <th className="pb-2 text-right">Units</th>
                  <th className="pb-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4D8CA]/60">
                {bestSellers.map((bs) => (
                  <tr key={bs.product_id}>
                    <td className="py-2.5 font-semibold">{bs.product_name}</td>
                    <td className="py-2.5 text-right">{bs.units_sold}</td>
                    <td className="py-2.5 text-right font-bold">
                      {formatCurrency(Number(bs.product_revenue))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="lg:col-span-6 coffee-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#2D211B]">
              Recent Orders
            </h2>
            <Link
              href={`/owner/businesses/${businessId}/orders`}
              className="text-xs font-semibold text-[#A47756]"
            >
              Manage orders
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="text-xs text-[#65432F]">No incoming orders yet.</p>
          ) : (
            <div className="divide-y divide-[#E4D8CA]">
              {recentOrders.map((ord) => (
                <Link
                  key={ord.id}
                  href={`/owner/businesses/${businessId}/orders/${ord.id}`}
                  className="flex items-center justify-between gap-3 py-2.5 hover:bg-[#F4EFE8]/50 px-2 rounded-lg"
                >
                  <div>
                    <p className="font-mono text-xs font-bold text-[#2D211B]">
                      {ord.order_number}
                    </p>
                    <p className="text-[11px] text-[#7F6B5D]">
                      {ord.customer?.full_name ?? "Customer"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <OrderStatusBadge status={ord.order_status} />
                    <span className="text-xs font-bold">
                      {formatCurrency(Number(ord.total_amount))}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {lowStock.length > 0 && (
        <div className="coffee-card p-6 space-y-3 border-l-4 border-l-rose-600">
          <h2 className="font-display text-lg font-bold text-rose-900">
            Low-Stock Ingredients ({lowStock.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {lowStock.map((ing) => (
              <span
                key={ing.id}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800"
              >
                {ing.name}: {ing.current_stock} {ing.unit} (min {ing.reorder_level})
              </span>
            ))}
          </div>
        </div>
      )}

      {memberRole === "owner" && (
        <section className="coffee-card p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#A47756]">
                Owner Lifecycle Actions
              </span>
              <h2 className="mt-0.5 font-display text-lg font-bold text-[#2D211B]">
                Business Management
              </h2>
              <p className="mt-1 text-xs text-[#65432F] max-w-2xl leading-relaxed">
                Retire from <strong>{business.name}</strong> by transferring ownership
                to an existing team member or closing the business without deleting
                your personal RideCoffee customer account, or launch another coffee
                shop using this same account.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href={`/owner/businesses/${businessId}/settings#business-management`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8] px-4 py-2.5 text-xs font-semibold text-[#2D211B] hover:border-[#A47756]"
            >
              <span>Retire from Current Business (Transfer or Close)</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/owner/onboarding"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D211B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F]"
            >
              <span>Register Another Business</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      )}
    </OwnerShell>
  );
}
