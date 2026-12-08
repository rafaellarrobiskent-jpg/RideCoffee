import React from "react";
import Link from "next/link";
import { Award, Briefcase, Coffee, ShoppingBag, Store, User, ArrowRight } from "lucide-react";
import { requireAuthenticatedContext } from "@/lib/auth";
import { loadUserBordersWithStarter, type SupabaseLikeClient } from "@/lib/borders";
import { getIncomingPendingOwnershipTransfers } from "@/lib/queries";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AvatarWithBorder } from "@/components/AvatarWithBorder";
import { OrderStatusBadge } from "@/components/StatusBadge";
import { PendingOwnershipTransfersBanner } from "@/components/PendingOwnershipTransfersBanner";
import { formatCurrency } from "@/lib/domain";
import type { Order } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const { profile: rawProfile, email, memberships } = await requireAuthenticatedContext("/account");
  const supabase = await createServerSupabaseClient();

  const [{ data: recentOrders }, borderState, incomingTransfers] =
    await Promise.all([
      supabase
        .from("orders")
        .select("*, business:businesses(id, name, slug)")
        .eq("customer_id", rawProfile.id)
        .order("created_at", { ascending: false })
        .limit(5),
      loadUserBordersWithStarter(
        supabase as unknown as SupabaseLikeClient,
        rawProfile
      ),
      getIncomingPendingOwnershipTransfers(rawProfile.id),
    ]);

  const profile = borderState.profile;
  const orders = (recentOrders ?? []) as Order[];
  const borders = borderState.ownedBorders;
  const ownedCount = memberships.filter(
    (m) => m.member_role === "owner" && m.business?.business_status !== "closed"
  ).length;
  const staffCount = memberships.filter(
    (m) => m.member_role !== "owner" && m.business?.business_status !== "closed"
  ).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="coffee-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <AvatarWithBorder
            avatarUrl={profile.avatar_url}
            borderUrl={profile.equipped_border?.image_url}
            borderName={profile.equipped_border?.name}
            fullName={profile.full_name}
            size="lg"
          />
          <div>
            <span className="inline-block rounded-full bg-[#F4EFE8] px-3 py-0.5 text-xs font-semibold text-[#65432F]">
              Customer Account
            </span>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#2D211B]">
              {profile.full_name}
            </h1>
            <p className="text-xs sm:text-sm text-[#65432F]">
              {email ?? profile.email}
              {profile.phone_number ? ` • ${profile.phone_number}` : ""}
            </p>
            {profile.equipped_border && (
              <p className="mt-1 text-xs font-medium text-[#A47756]">
                Equipped Border: {profile.equipped_border.name}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/account/profile"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4D8CA] bg-white px-4 py-2.5 text-xs font-semibold text-[#2D211B] hover:bg-[#F4EFE8]"
          >
            <User className="h-4 w-4" /> Edit Profile
          </Link>
          <Link
            href="/businesses"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D211B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F]"
          >
            <Coffee className="h-4 w-4" /> Browse Coffee Shops
          </Link>
        </div>
      </div>

      {/* Multi-Role Capabilities Strip */}
      <PendingOwnershipTransfersBanner initialTransfers={incomingTransfers} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          href={ownedCount > 0 ? "/owner" : "/owner/onboarding"}
          className="coffee-card coffee-card-hover p-5 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F4EFE8] text-[#65432F]">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#2D211B]">
                {ownedCount > 0
                  ? `Manage My Coffee Businesses (${ownedCount})`
                  : "Want to sell your own coffee?"}
              </h2>
              <p className="text-xs text-[#65432F]">
                {ownedCount > 0
                  ? "Open your isolated business owner workspaces"
                  : "Register a coffee shop using this same account—no duplicate account needed"}
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#A47756] shrink-0" />
        </Link>

        {staffCount > 0 && (
          <Link
            href="/staff"
            className="coffee-card coffee-card-hover p-5 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F4EFE8] text-[#65432F]">
                <Briefcase className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#2D211B]">
                  Staff Workspaces ({staffCount})
                </h2>
                <p className="text-xs text-[#65432F]">
                  Switch between coffee shops where you are an invited barista or manager
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#A47756] shrink-0" />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Link
          href="/account/orders"
          className="coffee-card coffee-card-hover p-6 space-y-2"
        >
          <ShoppingBag className="h-6 w-6 text-[#A47756]" />
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            My Orders ({orders.length})
          </h2>
          <p className="text-xs text-[#65432F]">
            Track pickup orders across every coffee business.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#65432F] pt-1">
            Order history <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          href="/account/rewards"
          className="coffee-card coffee-card-hover p-6 space-y-2"
        >
          <Award className="h-6 w-6 text-[#A47756]" />
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            Border Vault ({borders.length})
          </h2>
          <p className="text-xs text-[#65432F]">
            Equip unlocked profile borders and view event challenges.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#65432F] pt-1">
            Open gallery <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          href="/account/profile"
          className="coffee-card coffee-card-hover p-6 space-y-2"
        >
          <User className="h-6 w-6 text-[#A47756]" />
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            Profile Settings
          </h2>
          <p className="text-xs text-[#65432F]">
            Update display name, avatar picture, and equipped border.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#65432F] pt-1">
            Edit profile <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </div>

      <div className="coffee-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            Recent Pickup Orders
          </h2>
          <Link
            href="/account/orders"
            className="text-xs font-semibold text-[#A47756] hover:text-[#2D211B]"
          >
            View all
          </Link>
        </div>

        {orders.length === 0 ? (
          <p className="text-sm text-[#65432F] py-4">
            You haven&apos;t ordered from any coffee shops yet.{" "}
            <Link href="/businesses" className="font-semibold underline">
              Explore Coffee Directory
            </Link>
            .
          </p>
        ) : (
          <div className="divide-y divide-[#E4D8CA]">
            {orders.map((ord) => (
              <Link
                key={ord.id}
                href={`/account/orders/${ord.id}`}
                className="flex flex-wrap items-center justify-between gap-4 py-3.5 hover:bg-[#F4EFE8]/50 px-2 rounded-xl transition"
              >
                <div>
                  <p className="text-xs font-semibold text-[#A47756]">
                    {ord.business?.name ?? "Coffee Shop"}
                  </p>
                  <p className="font-mono text-sm font-bold text-[#2D211B]">
                    {ord.order_number}
                  </p>
                  <p className="text-xs text-[#7F6B5D]">
                    {new Date(ord.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <OrderStatusBadge status={ord.order_status} />
                  <span className="text-sm font-bold text-[#2D211B]">
                    {formatCurrency(Number(ord.total_amount))}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
