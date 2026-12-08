import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { ensureBusinessStandardCategories } from "@/lib/categories";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { BusinessCategoriesClient } from "@/components/owner/BusinessCategoriesClient";

export const dynamic = "force-dynamic";

export default async function BusinessCategoriesPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { supabase, business } = await requireBusinessAccess(
    businessId,
    ["owner", "manager"],
    `/owner/businesses/${businessId}/categories`
  );

  const categories = await ensureBusinessStandardCategories(supabase, businessId, {
    isClosed: business.business_status === "closed",
  });

  return (
    <OwnerShell
      business={business}
      title="Product Categories"
      subtitle="Manage the five general product categories for your coffee business."
    >
      <BusinessCategoriesClient
        businessId={businessId}
        initialCategories={categories}
      />
    </OwnerShell>
  );
}
