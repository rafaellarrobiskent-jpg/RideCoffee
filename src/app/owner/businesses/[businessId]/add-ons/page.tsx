import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { BusinessAddOnsClient } from "@/components/owner/BusinessAddOnsClient";
import type { AddOn } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BusinessAddOnsPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { supabase, business } = await requireBusinessAccess(
    businessId,
    ["owner", "manager"],
    `/owner/businesses/${businessId}/add-ons`
  );

  const { data } = await supabase
    .from("add_ons")
    .select("*")
    .eq("business_id", businessId)
    .order("name", { ascending: true });

  return (
    <OwnerShell
      business={business}
      title="Drink Add-Ons"
      subtitle="Manage add-on customizations available for your coffee products."
    >
      <BusinessAddOnsClient
        businessId={businessId}
        initialAddOns={(data ?? []) as AddOn[]}
      />
    </OwnerShell>
  );
}
