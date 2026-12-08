import React from "react";
import { requireBusinessAccess } from "@/lib/auth";
import { getBusinessManagementData } from "@/lib/queries";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { BusinessSettingsClient } from "@/components/owner/BusinessSettingsClient";
import { BusinessManagementSection } from "@/components/owner/BusinessManagementSection";

export const dynamic = "force-dynamic";

export default async function BusinessSettingsPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const { business } = await requireBusinessAccess(
    businessId,
    ["owner"],
    `/owner/businesses/${businessId}/settings`
  );

  const managementData = await getBusinessManagementData(businessId);

  return (
    <OwnerShell
      business={business}
      title="Business Profile & Management"
      subtitle="Update your coffee shop details, manage ownership transfers or permanent closure, or register another business."
    >
      <BusinessSettingsClient business={business} />
      <BusinessManagementSection
        business={business}
        eligibleMembers={managementData.eligibleMembers}
        initialTransfers={managementData.transfers}
        openOrdersCount={managementData.openOrdersCount}
      />
    </OwnerShell>
  );
}
