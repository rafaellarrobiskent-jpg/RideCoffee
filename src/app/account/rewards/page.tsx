import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAuthenticatedContext } from "@/lib/auth";
import {
  isStarterBorderId,
  loadUserBordersWithStarter,
  type SupabaseLikeClient,
} from "@/lib/borders";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { CustomerRewardsClient } from "@/components/CustomerRewardsClient";
import type { EventReward, ProfileBorder } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AccountRewardsPage() {
  const { profile: rawProfile } = await requireAuthenticatedContext(
    "/account/rewards"
  );
  const supabase = await createServerSupabaseClient();

  const [borderState, bordersRes, rewardsRes, completedOrdersRes] =
    await Promise.all([
      loadUserBordersWithStarter(
        supabase as unknown as SupabaseLikeClient,
        rawProfile
      ),
      supabase
        .from("profile_borders")
        .select("*, business:businesses(id, name, slug)")
        .eq("is_active", true)
        .order("created_at", { ascending: false }),
      supabase
        .from("event_rewards")
        .select(
          "*, event:events(*, business:businesses(id, name, slug)), profile_border:profile_borders(*)"
        ),
      supabase
        .from("orders")
        .select("id, business_id, created_at")
        .eq("customer_id", rawProfile.id)
        .eq("order_status", "Completed"),
    ]);

  const completedOrders = completedOrdersRes.data ?? [];
  const enrichedRewards = ((rewardsRes.data ?? []) as EventReward[]).map((rw) => {
    const start = rw.event ? new Date(rw.event.start_date).getTime() : 0;
    const end = rw.event ? new Date(rw.event.end_date).getTime() : 0;
    const count = completedOrders.filter((o) => {
      if (o.business_id !== rw.business_id) return false;
      const t = new Date(o.created_at).getTime();
      return rw.event ? t >= start && t <= end : false;
    }).length;
    return { ...rw, completed_during_event: count };
  });

  // Event border catalog lists shop event collectibles separately from the complimentary starter border
  const eventCatalogBorders = ((bordersRes.data ?? []) as ProfileBorder[]).filter(
    (b) => !isStarterBorderId(b.id)
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <Link
        href="/account"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#65432F] hover:text-[#2D211B]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Account
      </Link>
      <div>
        <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
          Permanent Collectible Gallery
        </span>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#2D211B]">
          Profile Border Vault
        </h1>
      </div>

      <CustomerRewardsClient
        profile={borderState.profile}
        allBorders={eventCatalogBorders}
        ownedBorders={borderState.ownedBorders}
        eventRewards={enrichedRewards}
        starterProvisioned={borderState.starterProvisioned}
      />
    </div>
  );
}
