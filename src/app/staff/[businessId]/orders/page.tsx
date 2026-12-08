import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { StaffWorkspaceShell } from "@/components/staff/StaffWorkspaceShell";
import { BusinessOrdersClient } from "@/components/owner/BusinessOrdersClient";
import type { Order } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function StaffBusinessOrdersPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { supabase, business, memberRole } = await requireBusinessAccess(
    businessId,
    ["owner", "manager", "barista", "staff"],
    `/staff/${businessId}/orders`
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
    <StaffWorkspaceShell
      business={business}
      memberRole={memberRole}
      activeTab="orders"
    >
      <BusinessOrdersClient
        businessId={businessId}
        initialOrders={(data ?? []) as Order[]}
        detailBasePath={`/staff/${businessId}/orders`}
      />
    </StaffWorkspaceShell>
  );
}
