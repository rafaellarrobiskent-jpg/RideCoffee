import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAuthenticatedContext } from "@/lib/auth";
import { loadUserBordersWithStarter, type SupabaseLikeClient } from "@/lib/borders";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ProfileSettingsClient } from "@/components/ProfileSettingsClient";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const { profile: rawProfile, email } = await requireAuthenticatedContext(
    "/account/profile"
  );
  const supabase = await createServerSupabaseClient();

  const borderState = await loadUserBordersWithStarter(
    supabase as unknown as SupabaseLikeClient,
    rawProfile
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
          Account Preferences
        </span>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#2D211B]">
          My Profile &amp; Equipped Border
        </h1>
      </div>

      <ProfileSettingsClient
        profile={borderState.profile}
        email={email ?? borderState.profile.email ?? ""}
        ownedBorders={borderState.ownedBorders}
      />
    </div>
  );
}
