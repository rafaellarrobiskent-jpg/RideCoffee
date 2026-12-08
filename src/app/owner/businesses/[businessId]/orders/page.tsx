import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { BusinessOrdersClient } from "@/components/owner/BusinessOrdersClient";
import type { Order } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BusinessOrdersPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { supabase, business } = await requireBusinessAccess(
    businessId,
    ["owner", "manager", "barista", "staff"],
    `/owner/businesses/${businessId}/orders`
  );

  const { data } = await supabase
    .from("orders")
    .select(
      `
      *,
      customer:profiles!orders_customer_id_fkey(id, full_name, email, phone_number),
      items:order_items(*, addons:order_item_addons(*))
    `
    )
    .eq("business_id", businessId)
    .order("created_at", { ascending: false });

  return (
    <OwnerShell
      business={business}
      title="Pickup Orders"
      subtitle="Accept, prepare, and complete pickup orders for your coffee business."
    >
      <BusinessOrdersClient
        businessId={businessId}
        initialOrders={(data ?? []) as Order[]}
        detailBasePath={`/owner/businesses/${businessId}/orders`}
      />
    </OwnerShell>
  );
}
