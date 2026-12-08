import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { STARTER_BORDER_ID } from "@/lib/borders";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { BusinessEventsRewardsClient } from "@/components/owner/BusinessEventsRewardsClient";
import type {
  EventRecord,
  EventReward,
  ProfileBorder,
  Promotion,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BusinessEventsPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { supabase, business } = await requireBusinessAccess(
    businessId,
    ["owner", "manager"],
    `/owner/businesses/${businessId}/events`
  );

  const [evRes, promoRes, borderRes, rwRes] = await Promise.all([
    supabase
      .from("events")
      .select("*")
      .eq("business_id", businessId)
      .order("start_date", { ascending: false }),
    supabase
      .from("promotions")
      .select("*")
      .eq("business_id", businessId)
      .order("end_date", { ascending: false }),
    supabase
      .from("profile_borders")
      .select("*")
      .or(`business_id.eq.${businessId},business_id.is.null`)
      .neq("id", STARTER_BORDER_ID)
      .order("created_at", { ascending: false }),
    supabase
      .from("event_rewards")
      .select("*, event:events(*), profile_border:profile_borders(*)")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <OwnerShell
      business={business}
      title="Events, Promotions & Border Rewards"
      subtitle="Run shop-specific seasonal events, discount promos, and permanent collectible profile borders."
    >
      <BusinessEventsRewardsClient
        businessId={businessId}
        initialEvents={(evRes.data ?? []) as EventRecord[]}
        initialPromotions={(promoRes.data ?? []) as Promotion[]}
        initialBorders={(borderRes.data ?? []) as ProfileBorder[]}
        initialRewards={(rwRes.data ?? []) as EventReward[]}
      />
    </OwnerShell>
  );
}
