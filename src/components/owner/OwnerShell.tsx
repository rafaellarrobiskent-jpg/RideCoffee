"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BarChart3,
  Boxes,
  Calendar,
  Coffee,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  PlusCircle,
  Settings,
  ShoppingBag,
  Users,
} from "lucide-react";
import { BusinessStatusBadge } from "@/components/StatusBadge";
import type { Business } from "@/lib/types";

export function OwnerShell({
  business,
  title,
  subtitle,
  children,
}: {
  business: Business;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const base = `/owner/businesses/${business.id}`;
  const [managedBusinesses, setManagedBusinesses] = useState<
    Pick<Business, "id" | "name" | "business_status">[]
  >([]);

  useEffect(() => {
    let active = true;
    fetch("/api/businesses?managed=true")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.businesses)) {
          setManagedBusinesses(data.businesses);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [business.id]);

  const navItems = [
    { href: `${base}/dashboard`, label: "Dashboard", icon: LayoutDashboard },
    { href: `${base}/orders`, label: "Orders", icon: ShoppingBag },
    { href: `${base}/products`, label: "Products", icon: Coffee },
    { href: `${base}/categories`, label: "Categories", icon: FolderTree },
    { href: `${base}/add-ons`, label: "Add-Ons", icon: PlusCircle },
    { href: `${base}/inventory`, label: "Inventory", icon: Boxes },
    { href: `${base}/staff`, label: "Staff & Invites", icon: Users },
    { href: `${base}/events`, label: "Events, Promos & Borders", icon: Calendar },
    { href: `${base}/reports`, label: "Sales Reports", icon: BarChart3 },
    { href: `${base}/settings`, label: "Settings & Management", icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Status Banner */}
      {business.business_status !== "approved" && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
            business.business_status === "closed"
              ? "border-stone-400 bg-stone-100 text-stone-900"
              : "border-rose-300 bg-rose-50 text-rose-900"
          }`}
        >
          <strong>
            Business Status:{" "}
            <span className="capitalize">{business.business_status}</span>.
          </strong>{" "}
          {business.business_status === "closed"
            ? "This coffee business has been permanently closed. Historical orders, inventory logs, and sales reports remain preserved in read-only archive mode; new orders and edits are disabled."
            : business.rejection_reason
            ? `Status note: ${business.rejection_reason}`
            : "This business is currently inactive and not visible in the public directory."}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3 space-y-4">
          <div className="coffee-card p-4 space-y-3 lg:sticky lg:top-24">
            <Link
              href="/owner"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#65432F] hover:text-[#2D211B]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All My Businesses
            </Link>

            <div className="flex items-center gap-3 border-b border-[#E4D8CA] pb-3">
              {business.logo_url ? (
                <img
                  src={business.logo_url}
                  alt={business.name}
                  className="h-11 w-11 rounded-xl object-cover border border-[#E4D8CA]"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2D211B] text-[#F4EFE8]">
                  <Coffee className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-[#2D211B]">
                  {business.name}
                </p>
                <div className="mt-0.5">
                  <BusinessStatusBadge status={business.business_status} />
                </div>
              </div>
            </div>

            {managedBusinesses.length > 1 && (
              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7F6B5D]">
                  Switch Business
                </label>
                <select
                  value={business.id}
                  onChange={(e) =>
                    router.push(`/owner/businesses/${e.target.value}/dashboard`)
                  }
                  className="w-full rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/50 px-2.5 py-1.5 text-xs font-semibold text-[#2D211B] outline-none focus:border-[#A47756]"
                >
                  {managedBusinesses.map((mb) => (
                    <option key={mb.id} value={mb.id}>
                      {mb.name} ({mb.business_status})
                    </option>
                  ))}
                  {business.business_status === "closed" && (
                    <option value={business.id}>
                      {business.name} (closed)
                    </option>
                  )}
                </select>
              </div>
            )}

            <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition ${
                      active
                        ? "bg-[#2D211B] text-white"
                        : "text-[#65432F] hover:bg-[#F4EFE8] hover:text-[#2D211B]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <Link
              href="/owner/onboarding"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E4D8CA] bg-white py-2 text-xs font-semibold text-[#65432F] hover:bg-[#F4EFE8] hover:text-[#2D211B]"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Register Another Business</span>
            </Link>

            {business.business_status === "approved" && business.is_active && (
              <Link
                href={`/businesses/${business.slug}`}
                target="_blank"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/70 py-2 text-xs font-semibold text-[#2D211B] hover:bg-[#F4EFE8]"
              >
                <span>Open Public Storefront</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </aside>

        <div className="lg:col-span-9 space-y-6 min-w-0">
          <div className="border-b border-[#E4D8CA] pb-4">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
              {business.name} Workspace
            </span>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#2D211B]">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-xs sm:text-sm text-[#65432F]">{subtitle}</p>
            )}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
