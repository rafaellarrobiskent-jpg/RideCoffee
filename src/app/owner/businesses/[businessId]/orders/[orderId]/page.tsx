import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { requireBusinessAccess } from "@/lib/auth";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { OrderStatusBadge } from "@/components/StatusBadge";
import { BusinessOrderDetailActions } from "@/components/owner/BusinessOrderDetailActions";
import { formatCurrency } from "@/lib/domain";
import type { Order } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BusinessOrderDetailPage({
  params,
}: {
  params: Promise<{ businessId: string; orderId: string }>;
}) {
  const { businessId, orderId } = await params;
  const { supabase, business } = await requireBusinessAccess(
    businessId,
    ["owner", "manager", "barista", "staff"],
    `/owner/businesses/${businessId}/orders/${orderId}`
  );

  const { data } = await supabase
    .from("orders")
    .select(
      `
      *,
      customer:profiles!orders_customer_id_fkey(id, full_name, email, phone_number),
      promotion:promotions(id, name),
      items:order_items(*, addons:order_item_addons(*)),
      status_history:order_status_history(
        *,
        actor:profiles!order_status_history_changed_by_fkey(id, full_name)
      )
    `
    )
    .eq("id", orderId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  const order = data as Order;
  const history = [...(order.status_history ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  return (
    <OwnerShell
      business={business}
      title={`Order ${order.order_number}`}
      subtitle="Inspect drink specifications, status timeline, and workflow controls."
    >
      <Link
        href={`/owner/businesses/${businessId}/orders`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#65432F] hover:text-[#2D211B]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Shop Orders
      </Link>

      <div className="coffee-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4D8CA] pb-5">
          <div>
            <p className="font-mono text-2xl font-bold text-[#2D211B]">
              {order.order_number}
            </p>
            <p className="mt-1 text-xs text-[#65432F]">
              Customer: <strong>{order.customer?.full_name}</strong> (
              {order.customer?.email}
              {order.customer?.phone_number
                ? ` • ${order.customer.phone_number}`
                : ""}
              )
            </p>
            <p className="text-xs text-[#7F6B5D]">
              Created: {new Date(order.created_at).toLocaleString()}
            </p>
          </div>

          <div className="text-right space-y-1">
            <OrderStatusBadge status={order.order_status} />
            <p className="text-xs text-[#65432F]">
              Inventory Deducted:{" "}
              <strong>{order.inventory_deducted ? "Yes" : "Not yet"}</strong>
            </p>
            <p className="text-base font-bold text-[#2D211B]">
              {formatCurrency(Number(order.total_amount))}
            </p>
          </div>
        </div>

        <BusinessOrderDetailActions
          order={order}
          readOnly={business.business_status === "closed"}
        />

        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            Drinks to Prepare
          </h2>
          <div className="divide-y divide-[#E4D8CA]">
            {(order.items ?? []).map((item) => (
              <div key={item.id} className="py-3 flex justify-between gap-4 text-sm">
                <div>
                  <p className="font-bold text-[#2D211B]">
                    {item.quantity}× {item.product_name_snapshot} (
                    {item.size_name_snapshot})
                  </p>
                  <p className="text-xs text-[#65432F]">
                    Sugar: {item.sugar_level} • {item.ice_level}
                  </p>
                  {item.addons && item.addons.length > 0 && (
                    <p className="text-xs text-[#7F6B5D]">
                      Add-ons:{" "}
                      {item.addons
                        .map((a) => `${a.quantity}× ${a.add_on_name_snapshot}`)
                        .join(", ")}
                    </p>
                  )}
                </div>
                <span className="font-semibold text-[#2D211B]">
                  {formatCurrency(Number(item.unit_price) * item.quantity)}
                </span>
              </div>
            ))}
          </div>
          {order.customer_notes && (
            <div className="rounded-xl bg-[#F4EFE8] p-3 text-xs text-[#65432F]">
              <strong>Customer Note:</strong> {order.customer_notes}
            </div>
          )}
        </div>

        <div className="border-t border-[#E4D8CA] pt-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            Order Status History
          </h2>
          <div className="space-y-2.5">
            {history.map((entry) => (
              <div key={entry.id} className="flex items-start gap-3 text-xs text-[#65432F]">
                <Clock className="h-4 w-4 text-[#A47756] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#2D211B]">
                    {entry.old_status ? `${entry.old_status} → ` : ""}
                    {entry.new_status}
                  </p>
                  {entry.notes && <p>{entry.notes}</p>}
                  <p className="text-[11px] text-[#7F6B5D]">
                    {new Date(entry.created_at).toLocaleString()}
                    {entry.actor ? ` • ${entry.actor.full_name}` : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </OwnerShell>
  );
}
