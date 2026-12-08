import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { BusinessReportsClient } from "@/components/owner/BusinessReportsClient";
import type { BusinessSalesSummary, Ingredient, Order } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BusinessReportsPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { supabase, business } = await requireBusinessAccess(
    businessId,
    ["owner", "manager"],
    `/owner/businesses/${businessId}/reports`
  );

  const [summaryRes, bestRes, ordersRes, ingRes] = await Promise.all([
    supabase
      .from("business_sales_summary")
      .select("*")
      .eq("business_id", businessId)
      .maybeSingle(),
    supabase
      .from("business_best_selling_products")
      .select("*")
      .eq("business_id", businessId)
      .order("units_sold", { ascending: false }),
    supabase
      .from("orders")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("ingredients")
      .select("*")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
  ]);

  const summary: BusinessSalesSummary = (summaryRes.data as BusinessSalesSummary) ?? {
    business_id: businessId,
    business_name: business.name,
    business_slug: business.slug,
    total_orders: 0,
    todays_orders: 0,
    total_sales: 0,
    todays_sales: 0,
    active_pipeline_order_value: 0,
    todays_pipeline_order_value: 0,
    pending_orders: 0,
    accepted_orders: 0,
    preparing_orders: 0,
    ready_orders: 0,
    completed_orders: 0,
    cancelled_orders: 0,
    low_stock_ingredients: 0,
  };

  return (
    <OwnerShell
      business={business}
      title="Business Sales Reports"
      subtitle="Export business order history and inspect top-selling drinks and ingredient health."
    >
      <BusinessReportsClient
        businessSlug={business.slug}
        summary={summary}
        bestSellers={(bestRes.data ?? []) as Array<{
          product_id: string;
          product_name: string;
          units_sold: number;
          product_revenue: number;
        }>}
        orders={(ordersRes.data ?? []) as Order[]}
        ingredients={(ingRes.data ?? []) as Ingredient[]}
      />
    </OwnerShell>
  );
}
