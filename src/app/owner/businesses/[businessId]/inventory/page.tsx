import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { BusinessInventoryClient } from "@/components/owner/BusinessInventoryClient";
import type { Ingredient, InventoryTransaction } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BusinessInventoryPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { supabase, business } = await requireBusinessAccess(
    businessId,
    ["owner", "manager"],
    `/owner/businesses/${businessId}/inventory`
  );

  const [ingRes, txRes] = await Promise.all([
    supabase
      .from("ingredients")
      .select("*")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
    supabase
      .from("inventory_transactions")
      .select(
        "*, ingredient:ingredients(id, name, unit), performer:profiles!inventory_transactions_performed_by_fkey(id, full_name)"
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return (
    <OwnerShell
      business={business}
      title="Ingredient Inventory"
      subtitle="Manage ingredients, stock-in entries, adjustments, and automatic deduction ledgers."
    >
      <BusinessInventoryClient
        businessId={businessId}
        initialIngredients={(ingRes.data ?? []) as Ingredient[]}
        initialTransactions={(txRes.data ?? []) as InventoryTransaction[]}
      />
    </OwnerShell>
  );
}
