import React from "react";
import Link from "next/link";
import { ArrowLeft, ClipboardList, LayoutDashboard, Store } from "lucide-react";
import type { Business, MemberRole } from "@/lib/types";

export function StaffWorkspaceShell({
  business,
  memberRole,
  activeTab,
  children,
}: {
  business: Business;
  memberRole: MemberRole;
  activeTab: "dashboard" | "orders";
  children: React.ReactNode;
}) {
  const base = `/staff/${business.id}`;
  const isManagerOrOwner = memberRole === "owner" || memberRole === "manager";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4D8CA] pb-4">
        <div>
          <Link
            href="/staff"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#65432F] hover:text-[#2D211B] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Switch Business Workspace
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#2D211B]">
            {business.name} — Staff Barista Queue
          </h1>
          <p className="text-xs text-[#A47756] font-semibold capitalize">
            Active Role: {memberRole}
          </p>
        </div>

        <nav className="flex flex-wrap gap-2">
          <Link
            href={`${base}/dashboard`}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "dashboard"
                ? "bg-[#2D211B] text-white"
                : "border border-[#E4D8CA] bg-white text-[#65432F] hover:bg-[#F4EFE8]"
            }`}
          >
            <LayoutDashboard className="h-4 w-4" /> Dashboard
          </Link>
          <Link
            href={`${base}/orders`}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "orders"
                ? "bg-[#2D211B] text-white"
                : "border border-[#E4D8CA] bg-white text-[#65432F] hover:bg-[#F4EFE8]"
            }`}
          >
            <ClipboardList className="h-4 w-4" /> Order Queue
          </Link>
          {isManagerOrOwner && (
            <Link
              href={`/owner/businesses/${business.id}/dashboard`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8] px-4 py-2 text-xs font-semibold text-[#2D211B]"
            >
              <Store className="h-4 w-4" /> Management View
            </Link>
          )}
        </nav>
      </div>

      {children}
    </div>
  );
}
