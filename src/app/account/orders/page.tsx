import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAuthenticatedContext } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { CustomerOrdersClient } from "@/components/CustomerOrdersClient";
import type { Order } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function CustomerOrdersPage() {
  const { profile } = await requireAuthenticatedContext("/account/orders");
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("orders")
    .select("*, business:businesses(id, name, slug), items:order_items(*)")
    .eq("customer_id", profile.id)
    .order("created_at", { ascending: false });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <Link
        href="/account"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#65432F] hover:text-[#2D211B]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Account
      </Link>
      <div>
        <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
          Order Tracking
        </span>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#2D211B]">
          My Pickup Orders &amp; History
        </h1>
      </div>

      <CustomerOrdersClient orders={(data ?? []) as Order[]} />
    </div>
  );
}
