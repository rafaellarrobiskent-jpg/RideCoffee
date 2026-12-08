import React from "react";
import Link from "next/link";
import { ArrowRight, Briefcase, Coffee } from "lucide-react";
import { requireAuthenticatedContext } from "@/lib/auth";
import { getIncomingPendingOwnershipTransfers } from "@/lib/queries";
import { BusinessStatusBadge } from "@/components/StatusBadge";
import { PendingOwnershipTransfersBanner } from "@/components/PendingOwnershipTransfersBanner";

export const dynamic = "force-dynamic";

export default async function StaffWorkspaceSelectorPage() {
  const { userId, memberships } = await requireAuthenticatedContext("/staff");
  const incomingTransfers = await getIncomingPendingOwnershipTransfers(userId);
  const activeMemberships = memberships.filter(
    (m) => m.is_active && m.business && m.business.business_status !== "closed"
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="border-b border-[#E4D8CA] pb-5">
        <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
          Barista &amp; Operations
        </span>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#2D211B]">
          Select Staff Workspace
        </h1>
        <p className="mt-1 text-sm text-[#65432F]">
          Choose which assigned coffee business you are managing right now. Access
          is granted strictly via accepted owner invitations.
        </p>
      </div>

      <PendingOwnershipTransfersBanner initialTransfers={incomingTransfers} />

      {activeMemberships.length === 0 ? (
        <div className="coffee-card p-12 text-center space-y-3">
          <Briefcase className="mx-auto h-10 w-10 text-[#A47756]" />
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            No Active Staff Memberships
          </h2>
          <p className="mx-auto max-w-md text-sm text-[#65432F]">
            Staff access requires accepting a one-time invitation link from a
            registered coffee business owner using your verified email address.
          </p>
          <Link
            href="/account"
            className="inline-block rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white"
          >
            Back to Customer Account
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {activeMemberships.map((m) => (
            <Link
              key={m.id}
              href={`/staff/${m.business_id}/dashboard`}
              className="coffee-card coffee-card-hover p-6 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  {m.business?.logo_url ? (
                    <img
                      src={m.business.logo_url}
                      alt={m.business.name}
                      className="h-12 w-12 rounded-xl object-cover border border-[#E4D8CA]"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#2D211B] text-[#F4EFE8]">
                      <Coffee className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#2D211B]">
                      {m.business?.name}
                    </h2>
                    <p className="text-xs capitalize text-[#A47756] font-semibold">
                      Role: {m.member_role}
                    </p>
                  </div>
                </div>
                {m.business && (
                  <BusinessStatusBadge status={m.business.business_status} />
                )}
              </div>

              <div className="flex items-center justify-between border-t border-[#E4D8CA] pt-3 text-xs text-[#65432F]">
                <span className="truncate">{m.business?.address}</span>
                <span className="font-semibold text-[#2D211B] inline-flex items-center gap-1 shrink-0">
                  Enter Workspace <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
