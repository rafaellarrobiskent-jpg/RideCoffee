import React from "react";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { BusinessDirectoryClient } from "@/components/BusinessDirectoryClient";
import type { Business } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BusinessesDirectoryPage() {
  const configured = hasSupabaseEnv();
  let businesses: Business[] = [];

  if (configured) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data } = await supabase
        .from("businesses")
        .select("*")
        .eq("business_status", "approved")
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      businesses = (data ?? []) as Business[];
    } catch {
      // Handled gracefully
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
          Discover Local Coffee Shops
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#2D211B]">
          Coffee Business Directory
        </h1>
        <p className="max-w-2xl text-sm text-[#65432F]">
          Browse active independent coffee shops and stalls, explore each
          business&apos;s unique menu and seasonal promos, and place a pickup order.
        </p>
      </div>

      <BusinessDirectoryClient
        initialBusinesses={businesses}
        configured={configured}
      />
    </div>
  );
}
