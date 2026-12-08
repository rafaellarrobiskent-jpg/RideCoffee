import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, Store } from "lucide-react";
import { requireAuthenticatedContext } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { OrderStatusBadge } from "@/components/StatusBadge";
import { formatCurrency } from "@/lib/domain";
import type { Order, OrderStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const WORKFLOW_STEPS: OrderStatus[] = [
  "Pending",
  "Accepted",
  "Preparing",
  "Ready for Pickup",
  "Completed",
];

export default async function CustomerOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { profile } = await requireAuthenticatedContext(`/account/orders/${id}`);
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("orders")
    .select(
      `
      *,
      business:businesses(id, name, slug, address),
      promotion:promotions(id, name),
      items:order_items(
        *,
        addons:order_item_addons(*)
      ),
      status_history:order_status_history(
        *,
        actor:profiles!order_status_history_changed_by_fkey(id, full_name)
      )
    `
    )
    .eq("id", id)
    .maybeSingle();

  if (!data || data.customer_id !== profile.id) {
    notFound();
  }

  const order = data as Order;
  const currentStepIdx = WORKFLOW_STEPS.indexOf(order.order_status);
  const history = [...(order.status_history ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <Link
        href="/account/orders"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#65432F] hover:text-[#2D211B]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to My Orders
      </Link>

      <div className="coffee-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4D8CA] pb-5">
          <div>
            {order.business && (
              <Link
                href={`/businesses/${order.business.slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A47756] hover:underline"
              >
                <Store className="h-3.5 w-3.5" />
                {order.business.name}
              </Link>
            )}
            <h1 className="mt-1 font-mono text-2xl font-bold text-[#2D211B]">
              {order.order_number}
            </h1>
            <p className="text-xs text-[#7F6B5D]">
              Placed {new Date(order.created_at).toLocaleString()}
              {order.business?.address ? ` • Pickup at ${order.business.address}` : ""}
            </p>
          </div>
          <div className="text-right space-y-1">
            <OrderStatusBadge status={order.order_status} />
            <p className="text-xs text-[#65432F] capitalize">
              Payment: Cash upon Pickup ({order.payment_status})
            </p>
          </div>
        </div>

        {order.order_status !== "Cancelled" && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {WORKFLOW_STEPS.map((step, idx) => {
              const reached = currentStepIdx >= idx;
              return (
                <div
                  key={step}
                  className={`rounded-xl border p-3 text-center ${
                    reached
                      ? "border-[#65432F] bg-[#F4EFE8] text-[#2D211B]"
                      : "border-[#E4D8CA] bg-white text-[#7F6B5D]"
                  }`}
                >
                  <CheckCircle2
                    className={`mx-auto h-4 w-4 ${
                      reached ? "text-emerald-700" : "text-stone-300"
                    }`}
                  />
                  <p className="mt-1 text-[11px] font-semibold">{step}</p>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            Ordered Drinks
          </h2>
          <div className="divide-y divide-[#E4D8CA]">
            {(order.items ?? []).map((item) => {
              const addonsTotal = (item.addons ?? []).reduce(
                (s, a) => s + Number(a.additional_price) * a.quantity,
                0
              );
              const lineTotal =
                (Number(item.unit_price) + addonsTotal) * item.quantity;

              return (
                <div key={item.id} className="py-3.5 flex justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#2D211B]">
                      {item.quantity}× {item.product_name_snapshot} (
                      {item.size_name_snapshot})
                    </p>
                    <p className="text-xs text-[#65432F]">
                      Sugar: {item.sugar_level} • {item.ice_level} • Base{" "}
                      {formatCurrency(Number(item.unit_price))}
                    </p>
                    {item.addons && item.addons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.addons.map((addon) => (
                          <span
                            key={addon.id}
                            className="rounded-lg bg-[#F4EFE8] px-2 py-0.5 text-[11px] text-[#65432F]"
                          >
                            +{addon.quantity}× {addon.add_on_name_snapshot} (
                            {formatCurrency(Number(addon.additional_price))})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="text-sm font-bold text-[#2D211B] whitespace-nowrap">
                    {formatCurrency(lineTotal)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {order.customer_notes && (
          <div className="rounded-xl bg-[#F4EFE8] p-4 text-xs text-[#65432F]">
            <strong className="text-[#2D211B]">Customer Notes:</strong>{" "}
            {order.customer_notes}
          </div>
        )}

        <div className="border-t border-[#E4D8CA] pt-4 space-y-1.5 text-sm max-w-xs ml-auto">
          <div className="flex justify-between text-[#65432F]">
            <span>Subtotal</span>
            <span>{formatCurrency(Number(order.subtotal))}</span>
          </div>
          <div className="flex justify-between text-emerald-700">
            <span>
              Discount{order.promotion ? ` (${order.promotion.name})` : ""}
            </span>
            <span>-{formatCurrency(Number(order.discount_amount))}</span>
          </div>
          <div className="flex justify-between border-t border-[#E4D8CA] pt-2 text-base font-bold text-[#2D211B]">
            <span>Total Payable</span>
            <span>{formatCurrency(Number(order.total_amount))}</span>
          </div>
        </div>

        <div className="border-t border-[#E4D8CA] pt-6 space-y-3">
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            Status Timeline
          </h2>
          <div className="space-y-2.5">
            {history.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-3 text-xs text-[#65432F]"
              >
                <Clock className="h-4 w-4 text-[#A47756] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#2D211B]">
                    {entry.old_status ? `${entry.old_status} → ` : ""}
                    {entry.new_status}
                  </p>
                  {entry.notes && <p>{entry.notes}</p>}
                  <p className="text-[11px] text-[#7F6B5D]">
                    {new Date(entry.created_at).toLocaleString()}
                    {entry.actor ? ` • by ${entry.actor.full_name}` : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
