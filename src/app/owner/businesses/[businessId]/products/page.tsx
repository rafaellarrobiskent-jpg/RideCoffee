import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { ensureBusinessStandardCategories } from "@/lib/categories";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { BusinessProductsClient } from "@/components/owner/BusinessProductsClient";
import type {
  AddOn,
  Ingredient,
  Product,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BusinessProductsPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { supabase, business } = await requireBusinessAccess(
    businessId,
    ["owner", "manager"],
    `/owner/businesses/${businessId}/products`
  );

  const [prodRes, categories, addonRes, ingRes] = await Promise.all([
    supabase
      .from("products")
      .select("*, category:categories(*), sizes:product_sizes(*), product_add_ons(*)")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false }),
    ensureBusinessStandardCategories(supabase, businessId, {
      isClosed: business.business_status === "closed",
    }),
    supabase
      .from("add_ons")
      .select("*")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
    supabase
      .from("ingredients")
      .select("*")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
  ]);

  return (
    <OwnerShell
      business={business}
      title="Products & Menu Catalog"
      subtitle="Add coffee products, sizes, prices, allowed add-ons, and ingredient recipes for this shop."
    >
      <BusinessProductsClient
        businessId={businessId}
        initialProducts={(prodRes.data ?? []) as Product[]}
        categories={categories}
        addOns={(addonRes.data ?? []) as AddOn[]}
        ingredients={(ingRes.data ?? []) as Ingredient[]}
      />
    </OwnerShell>
  );
}
