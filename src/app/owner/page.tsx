import React from "react";
import Link from "next/link";
import { Archive, ArrowRight, Coffee, Plus, Store } from "lucide-react";
import { requireAuthenticatedContext } from "@/lib/auth";
import { getIncomingPendingOwnershipTransfers } from "@/lib/queries";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { BusinessStatusBadge } from "@/components/StatusBadge";
import { PendingOwnershipTransfersBanner } from "@/components/PendingOwnershipTransfersBanner";
import type { Business } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function OwnerHubPage() {
  const ctx = await requireAuthenticatedContext("/owner");
  const supabase = await createServerSupabaseClient();

  const [{ data }, incomingTransfers] = await Promise.all([
    supabase
      .from("businesses")
      .select("*")
      .eq("owner_id", ctx.userId)
      .order("created_at", { ascending: false }),
    getIncomingPendingOwnershipTransfers(ctx.userId),
  ]);

  const ownedBusinesses = (data ?? []) as Business[];
  const activeOwned = ownedBusinesses.filter(
    (b) => b.business_status !== "closed"
  );
  const closedOwned = ownedBusinesses.filter(
    (b) => b.business_status === "closed"
  );

  const managedOnly = ctx.memberships
    .filter(
      (m) =>
        m.is_active &&
        m.member_role === "manager" &&
        m.business &&
        m.business.owner_id !== ctx.userId &&
        m.business.business_status !== "closed"
    )
    .map((m) => m.business as Business);

  const activeWorkspaces = [...activeOwned, ...managedOnly];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4D8CA] pb-5">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
            Business Owner Control Center
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#2D211B]">
            My Coffee Businesses
          </h1>
          <p className="mt-1 text-sm text-[#65432F]">
            Each coffee business maintains an isolated catalog, staff roster,
            inventory ledger, and analytics workspace under your same RideCoffee
            account.
          </p>
        </div>

        <Link
          href="/owner/onboarding"
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F]"
        >
          <Plus className="h-4 w-4" /> Register Another Coffee Business
        </Link>
      </div>

      <PendingOwnershipTransfersBanner initialTransfers={incomingTransfers} />

      {activeWorkspaces.length === 0 ? (
        <div className="coffee-card p-12 text-center space-y-4">
          <Store className="mx-auto h-12 w-12 text-[#A47756]" />
          <h2 className="font-display text-2xl font-bold text-[#2D211B]">
            {closedOwned.length > 0
              ? "Ready for Your Next Coffee Venture"
              : "Create Your First Coffee Business"}
          </h2>
          <p className="mx-auto max-w-lg text-sm text-[#65432F] leading-relaxed">
            {closedOwned.length > 0
              ? "You currently have no active coffee businesses. Your personal RideCoffee account, customer orders, and rewards remain intact, and you can register another coffee business whenever you are ready."
              : "You haven't registered an active coffee business yet. Complete onboarding to launch your dedicated storefront, menu catalog, inventory tracker, and staff invitation portal."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/owner/onboarding"
              className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#65432F]"
            >
              Register a Coffee Business <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/account"
              className="inline-flex items-center gap-2 rounded-xl border border-[#E4D8CA] bg-white px-5 py-3 text-sm font-semibold text-[#2D211B] hover:bg-[#F4EFE8]"
            >
              Go to Customer Account
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {activeWorkspaces.map((biz) => {
            const isOwner = biz.owner_id === ctx.userId;
            return (
              <div
                key={biz.id}
                className="coffee-card p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      {biz.logo_url ? (
                        <img
                          src={biz.logo_url}
                          alt={biz.name}
                          className="h-14 w-14 rounded-2xl object-cover border border-[#E4D8CA]"
                        />
                      ) : (
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2D211B] text-[#F4EFE8]">
                          <Coffee className="h-6 w-6" />
                        </div>
                      )}
                      <div>
                        <span className="text-[11px] font-semibold uppercase text-[#A47756]">
                          {biz.business_type} • {isOwner ? "Owner" : "Manager"}
                        </span>
                        <h2 className="font-display text-xl font-bold text-[#2D211B]">
                          {biz.name}
                        </h2>
                        <p className="font-mono text-[11px] text-[#7F6B5D]">
                          /businesses/{biz.slug}
                        </p>
                      </div>
                    </div>
                    <BusinessStatusBadge status={biz.business_status} />
                  </div>

                  <p className="text-xs text-[#65432F] line-clamp-2">
                    {biz.description || biz.address}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4D8CA] pt-4">
                  <span className="text-xs text-[#7F6B5D]">
                    {biz.is_active ? "Storefront Active" : "Storefront Paused"}
                  </span>
                  <div className="flex items-center gap-2">
                    {isOwner && (
                      <Link
                        href={`/owner/businesses/${biz.id}/settings#business-management`}
                        className="rounded-xl border border-[#E4D8CA] px-3 py-2 text-xs font-semibold text-[#65432F] hover:bg-[#F4EFE8]"
                      >
                        Manage Lifecycle
                      </Link>
                    )}
                    <Link
                      href={`/owner/businesses/${biz.id}/dashboard`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D211B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#65432F]"
                    >
                      Open Workspace <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {closedOwned.length > 0 && (
        <div className="space-y-4 pt-4 border-t border-[#E4D8CA]">
          <div className="flex items-center gap-2 text-sm font-bold text-[#65432F]">
            <Archive className="h-4 w-4" />
            <h2>Closed Businesses Archive ({closedOwned.length})</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {closedOwned.map((biz) => (
              <div
                key={biz.id}
                className="coffee-card bg-stone-50/90 border-stone-300 p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#2D211B]">
                      {biz.name}
                    </h3>
                    <p className="text-xs text-[#7F6B5D]">
                      Closed{" "}
                      {biz.closed_at
                        ? new Date(biz.closed_at).toLocaleDateString()
                        : ""}
                    </p>
                    {biz.closure_reason && (
                      <p className="mt-1 text-xs text-[#65432F]">
                        Note: {biz.closure_reason}
                      </p>
                    )}
                  </div>
                  <BusinessStatusBadge status={biz.business_status} />
                </div>

                <div className="flex items-center justify-between border-t border-stone-200 pt-3 text-xs">
                  <span className="text-[#7F6B5D]">Read-only historical archive</span>
                  <Link
                    href={`/owner/businesses/${biz.id}/reports`}
                    className="inline-flex items-center gap-1 font-semibold text-[#2D211B] hover:underline"
                  >
                    View Sales Archive <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
