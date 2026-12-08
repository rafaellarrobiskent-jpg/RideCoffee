import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { BusinessStaffClient } from "@/components/owner/BusinessStaffClient";
import type { BusinessMembership, StaffInvitation } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BusinessStaffPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { supabase, business, memberRole } = await requireBusinessAccess(
    businessId,
    ["owner", "manager"],
    `/owner/businesses/${businessId}/staff`
  );

  const [membersRes, invRes] = await Promise.all([
    supabase
      .from("business_memberships")
      .select(
        "*, user:profiles!business_memberships_user_id_fkey(id, full_name, email, phone_number, avatar_url)"
      )
      .eq("business_id", businessId)
      .order("joined_at", { ascending: true }),
    supabase
      .from("staff_invitations")
      .select(
        "id, business_id, invited_email, invited_role, status, invited_by, accepted_by, expires_at, created_at, accepted_at"
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <OwnerShell
      business={business}
      title="Staff Invitations & Team"
      subtitle="Invite staff via verified email tokens, manage roles, and revoke unused invites."
    >
      <BusinessStaffClient
        businessId={businessId}
        currentMemberRole={memberRole}
        readOnly={business.business_status === "closed"}
        initialMembers={(membersRes.data ?? []) as BusinessMembership[]}
        initialInvitations={(invRes.data ?? []) as StaffInvitation[]}
      />
    </OwnerShell>
  );
}
