"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  CheckCircle2,
  Coffee,
  Loader2,
  Lock,
  Sparkles,
  XCircle,
} from "lucide-react";
import { AvatarWithBorder } from "./AvatarWithBorder";
import { useToast } from "./ToastProvider";
import {
  getBorderCategory,
  isStarterBorderId,
  STARTER_BORDER_META,
} from "@/lib/borders";
import type { EventReward, Profile, ProfileBorder, UserBorder } from "@/lib/types";

interface CustomerRewardsClientProps {
  profile: Profile;
  allBorders: ProfileBorder[];
  ownedBorders: UserBorder[];
  eventRewards: Array<EventReward & { completed_during_event: number }>;
  starterProvisioned?: boolean;
}

export function CustomerRewardsClient({
  profile,
  allBorders,
  ownedBorders,
  eventRewards,
  starterProvisioned = true,
}: CustomerRewardsClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [equippedId, setEquippedId] = useState<string | null>(
    profile.equipped_border_id
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const ownedMap = new Map(ownedBorders.map((ub) => [ub.border_id, ub]));

  const equippedBorder =
    (equippedId ? ownedMap.get(equippedId)?.border : null) ??
    (equippedId && profile.equipped_border?.id === equippedId
      ? profile.equipped_border
      : null) ??
    allBorders.find((b) => b.id === equippedId) ??
    null;

  const equippedCategory = equippedBorder
    ? getBorderCategory(
        equippedBorder,
        eventRewards.some((r) => r.profile_border_id === equippedBorder.id)
      )
    : null;

  const handleEquip = async (borderId: string, borderName?: string) => {
    setBusyAction(borderId);
    try {
      const res = await fetch("/api/rewards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "equip", border_id: borderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not equip border.", "error");
        return;
      }
      setEquippedId(borderId);
      showToast(
        borderName ? `${borderName} equipped!` : "Profile border equipped!",
        "success"
      );
      router.refresh();
    } catch {
      showToast("Network error equipping border.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnequip = async () => {
    setBusyAction("UNEQUIP");
    try {
      const res = await fetch("/api/rewards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unequip", border_id: null }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not unequip border.", "error");
        return;
      }
      setEquippedId(null);
      showToast("Profile border unequipped.", "info");
      router.refresh();
    } catch {
      showToast("Network error unequipping border.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const hasStarterOwned = ownedBorders.some((ub) => isStarterBorderId(ub.border_id));

  return (
    <div className="space-y-10">
      {/* Live Active Avatar Showcase */}
      <div className="coffee-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
          <AvatarWithBorder
            avatarUrl={profile.avatar_url}
            borderUrl={equippedBorder?.image_url ?? null}
            borderName={equippedBorder?.name ?? null}
            fullName={profile.full_name}
            size="xl"
          />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#A47756]">
                <Sparkles className="h-3.5 w-3.5" /> Active Showcase
              </span>
              {equippedCategory === "starter" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  <Coffee className="h-3 w-3" /> Starter Welcome Border
                </span>
              )}
              {equippedCategory === "event" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <Award className="h-3 w-3" /> Event-Exclusive
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl font-bold text-[#2D211B]">
              {equippedBorder ? equippedBorder.name : "No Border Equipped"}
            </h2>
            <p className="text-xs sm:text-sm text-[#65432F] max-w-md leading-relaxed">
              {equippedBorder?.description ||
                "Select any collected border below to wrap your avatar, or switch freely anytime."}
            </p>
          </div>
        </div>

        {equippedId && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleUnequip}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E4D8CA] bg-white px-4 py-2.5 text-xs font-semibold text-[#65432F] hover:bg-[#F4EFE8] hover:text-[#2D211B] transition disabled:opacity-60 shrink-0"
          >
            {busyAction === "UNEQUIP" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            <span>{busyAction === "UNEQUIP" ? "Unequipping..." : "Unequip Border"}</span>
          </button>
        )}
      </div>

      {/* Starter Border SQL Migration Notice if database migration has not been executed yet */}
      {!starterProvisioned && !hasStarterOwned && (
        <div className="coffee-card border-amber-200 bg-amber-50/70 p-6 flex flex-col sm:flex-row items-center gap-5">
          <AvatarWithBorder
            avatarUrl={profile.avatar_url}
            borderUrl={STARTER_BORDER_META.image_url}
            borderName={STARTER_BORDER_META.name}
            fullName={profile.full_name}
            size="lg"
          />
          <div className="space-y-1 text-center sm:text-left">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
              <Coffee className="h-3 w-3" /> Starter Welcome Border Preview
            </span>
            <h3 className="font-display text-lg font-bold text-[#2D211B]">
              {STARTER_BORDER_META.name}
            </h3>
            <p className="text-xs text-[#65432F] leading-relaxed">
              Starter border database provisioning is pending manual SQL execution of{" "}
              <code className="font-mono">
                supabase/migrations/20261208_starter_profile_border.sql
              </code>{" "}
              in Supabase. Once applied, it is automatically added and equipped for all
              eligible accounts.
            </p>
          </div>
        </div>
      )}

      {/* Collected Permanent Borders Vault */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#2D211B]">
              Collected Borders ({ownedBorders.length})
            </h2>
            <p className="text-xs text-[#65432F]">
              Switch anytime between your complimentary starter border and permanent
              event-exclusive collectibles.
            </p>
          </div>
        </div>

        {ownedBorders.length === 0 ? (
          <div className="coffee-card p-8 text-center text-sm text-[#65432F]">
            You haven&apos;t collected any profile borders yet. Refresh after signing
            in to load your RideCoffee welcome border or complete orders during active
            shop events below!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ownedBorders.map((ub) => {
              const border = ub.border;
              const isEquipped = equippedId === ub.border_id;
              const isBusyThis = busyAction === ub.border_id;
              const isBusyUnequip = isEquipped && busyAction === "UNEQUIP";
              const category = getBorderCategory(
                border ?? { id: ub.border_id, business_id: null },
                Boolean(ub.event_reward_id) ||
                  eventRewards.some((r) => r.profile_border_id === ub.border_id)
              );

              return (
                <div
                  key={ub.border_id}
                  className={`coffee-card p-5 flex flex-col justify-between gap-4 transition ${
                    isEquipped
                      ? "ring-2 ring-[#A47756] bg-[#FFFDF9]"
                      : "hover:border-[#C19A7B]"
                  }`}
                >
                  <div className="space-y-3">
                    {/* Header badges: Starter vs Event-Exclusive + Equipped status */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {category === "starter" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                          <Coffee className="h-3 w-3" /> Starter Border
                        </span>
                      ) : category === "event" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <Award className="h-3 w-3" /> Event-Exclusive
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F4EFE8] border border-[#E4D8CA] px-2.5 py-0.5 text-[11px] font-semibold text-[#65432F]">
                          <Award className="h-3 w-3" /> Legacy Collectible
                        </span>
                      )}

                      {isEquipped && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#2D211B] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          <CheckCircle2 className="h-3 w-3 text-amber-300" /> Equipped
                        </span>
                      )}
                    </div>

                    {/* Preview around user's own avatar */}
                    <div className="flex items-center gap-4">
                      <AvatarWithBorder
                        avatarUrl={profile.avatar_url}
                        borderUrl={border?.image_url ?? null}
                        borderName={border?.name ?? null}
                        fullName={profile.full_name}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#A47756] truncate">
                          {category === "starter"
                            ? "RideCoffee Welcome Reward"
                            : border?.business?.name ?? "Legacy Collectible"}
                        </p>
                        <h3 className="font-display text-lg font-bold text-[#2D211B] leading-snug">
                          {border?.name ?? "Collector Border"}
                        </h3>
                        <p className="text-[11px] text-[#7F6B5D] mt-0.5">
                          {category === "starter"
                            ? "Granted automatically • Permanent"
                            : `Unlocked ${new Date(ub.earned_at).toLocaleDateString()}`}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-[#65432F] leading-relaxed">
                      {border?.description || "Permanent collector profile border."}
                    </p>
                  </div>

                  {isEquipped ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleUnequip}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#A47756]/50 bg-[#F4EFE8] py-2 text-xs font-semibold text-[#2D211B] hover:bg-[#EBE3D7] transition disabled:opacity-60"
                    >
                      {isBusyUnequip ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-[#65432F]" />
                      )}
                      <span>{isBusyUnequip ? "Unequipping..." : "Unequip"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleEquip(ub.border_id, border?.name)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2D211B] py-2 text-xs font-semibold text-white hover:bg-[#65432F] transition disabled:opacity-60"
                    >
                      {isBusyThis && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>{isBusyThis ? "Equipping..." : "Equip Border"}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Event-Exclusive Border Catalog & Unlock Guide */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#2D211B]">
            Event-Exclusive Border Catalog &amp; Unlock Guide
          </h2>
          <p className="text-xs text-[#65432F]">
            Complete qualifying orders while a coffee shop&apos;s seasonal event is
            published and active to permanently unlock these exclusive borders.
          </p>
        </div>

        {allBorders.length === 0 ? (
          <div className="coffee-card p-8 text-center text-sm text-[#65432F]">
            No collectible event borders have been published yet. Coffee shops will
            list event unlockable borders here.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {allBorders.map((border) => {
              const owned = ownedMap.has(border.id);
              const isEquipped = equippedId === border.id;
              const linkedReward = eventRewards.find(
                (r) => r.profile_border_id === border.id
              );

              return (
                <div
                  key={border.id}
                  className="coffee-card p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <Award className="h-3 w-3" /> Event-Exclusive
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          owned ? "text-emerald-700" : "text-[#A47756]"
                        }`}
                      >
                        {isEquipped ? "Equipped" : owned ? "Unlocked" : "Locked"}
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="relative">
                        <div className={owned ? "" : "opacity-75 grayscale"}>
                          <AvatarWithBorder
                            avatarUrl={profile.avatar_url}
                            borderUrl={border.image_url}
                            borderName={border.name}
                            fullName={profile.full_name}
                            size="md"
                          />
                        </div>
                        {!owned && (
                          <span className="absolute -bottom-1 -right-1 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-[#2D211B] text-white shadow-xs">
                            <Lock className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#A47756] truncate">
                          {border.business?.name ?? "Legacy Collectible"}
                        </p>
                        <h3 className="font-display text-base font-bold text-[#2D211B]">
                          {border.name}
                        </h3>
                      </div>
                    </div>

                    <p className="text-xs text-[#65432F] leading-relaxed">
                      {border.description || "Collectible seasonal event border."}
                    </p>
                  </div>

                  {linkedReward ? (
                    <div className="rounded-xl bg-[#F4EFE8] p-3 text-xs text-[#65432F] space-y-1">
                      <p className="font-semibold text-[#2D211B]">
                        Event: {linkedReward.event?.title ?? "Seasonal Event"}
                      </p>
                      <p>
                        Requirement: {linkedReward.required_completed_orders} completed
                        order(s) • Your progress:{" "}
                        <strong>
                          {Math.min(
                            linkedReward.completed_during_event,
                            linkedReward.required_completed_orders
                          )}
                          /{linkedReward.required_completed_orders}
                        </strong>
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#7F6B5D]">
                      Assigned to upcoming or archived seasonal rewards.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
