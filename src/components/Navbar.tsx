"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Coffee,
  LogOut,
  Menu,
  ShoppingBag,
  Store,
  User,
  X,
} from "lucide-react";
import { useCart } from "./CartContext";
import { AvatarWithBorder } from "./AvatarWithBorder";
import { useToast } from "./ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { BusinessMembership, Profile } from "@/lib/types";

interface NavbarProps {
  profile: Profile | null;
  memberships: BusinessMembership[];
  supabaseConfigured: boolean;
}

export function Navbar({
  profile,
  memberships,
  supabaseConfigured,
}: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { itemCount } = useCart();
  const { showToast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const hasOwnerWorkspace =
    profile?.account_type === "business_owner" ||
    memberships.some((m) => m.member_role === "owner" && m.is_active);
  const hasStaffWorkspace = memberships.some(
    (m) => m.member_role !== "owner" && m.is_active
  );

  const handleLogout = async () => {
    if (!supabaseConfigured) return;
    setLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      showToast("Signed out successfully.", "success");
      setMobileOpen(false);
      router.push("/login");
      router.refresh();
    } catch {
      showToast("Could not sign out. Please try again.", "error");
    } finally {
      setLoggingOut(false);
    }
  };

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/businesses", label: "Coffee Shops" },
    { href: "/about", label: "About" },
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4D8CA] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[#2D211B] shrink-0"
          onClick={() => setMobileOpen(false)}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2D211B] text-[#F4EFE8] shadow-xs">
            <Coffee className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <span className="font-display text-lg font-bold tracking-tight block">
              RideCoffee
            </span>
            <span className="text-[10px] uppercase tracking-[0.16em] text-[#A47756] block -mt-0.5">
              Coffee Network
            </span>
          </div>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                isActive(item.href)
                  ? "bg-[#F4EFE8] text-[#2D211B] font-semibold"
                  : "text-[#65432F] hover:bg-[#F4EFE8]/70 hover:text-[#2D211B]"
              }`}
            >
              {item.label}
            </Link>
          ))}

          {hasOwnerWorkspace && (
            <Link
              href="/owner"
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                pathname.startsWith("/owner")
                  ? "bg-[#65432F] text-white"
                  : "text-[#65432F] hover:bg-[#F4EFE8]"
              }`}
            >
              <Store className="h-4 w-4" />
              My Businesses
            </Link>
          )}

          {hasStaffWorkspace && (
            <Link
              href="/staff"
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                pathname.startsWith("/staff")
                  ? "bg-[#A47756] text-white"
                  : "text-[#65432F] hover:bg-[#F4EFE8]"
              }`}
            >
              <Briefcase className="h-4 w-4" />
              Staff Portal
            </Link>
          )}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-3">
          <Link
            href="/cart"
            className="relative inline-flex items-center gap-2 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/60 px-3.5 py-2 text-sm font-medium text-[#2D211B] hover:border-[#A47756] hover:bg-[#F4EFE8] transition"
          >
            <ShoppingBag className="h-4 w-4 text-[#65432F]" />
            <span>Cart</span>
            {itemCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#65432F] px-1.5 text-xs font-bold text-white">
                {itemCount}
              </span>
            )}
          </Link>

          {profile ? (
            <div className="flex items-center gap-2.5 pl-1 border-l border-[#E4D8CA]">
              <Link
                href="/account"
                className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-[#F4EFE8] transition"
              >
                <AvatarWithBorder
                  avatarUrl={profile.avatar_url}
                  borderUrl={profile.equipped_border?.image_url}
                  borderName={profile.equipped_border?.name}
                  fullName={profile.full_name}
                  size="sm"
                />
                <div className="text-left leading-tight max-w-[130px]">
                  <p className="truncate text-xs font-semibold text-[#2D211B]">
                    {profile.full_name}
                  </p>
                  <p className="text-[11px] text-[#A47756] font-medium">
                    {hasOwnerWorkspace
                      ? "Owner & Customer"
                      : hasStaffWorkspace
                      ? "Staff & Customer"
                      : "Customer"}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                title="Logout"
                className="inline-flex items-center gap-1 rounded-xl border border-[#E4D8CA] px-3 py-2 text-xs font-medium text-[#65432F] hover:bg-rose-50 hover:border-rose-200 hover:text-rose-800 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{loggingOut ? "..." : "Logout"}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-[#65432F] hover:bg-[#F4EFE8] transition"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="rounded-xl bg-[#2D211B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#65432F] transition shadow-xs"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Actions */}
        <div className="flex md:hidden items-center gap-2">
          <Link
            href="/cart"
            aria-label="Shopping cart"
            className="relative inline-flex items-center justify-center rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/70 p-2 text-[#2D211B]"
          >
            <ShoppingBag className="h-5 w-5" />
            {itemCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#65432F] px-1 text-[11px] font-bold text-white">
                {itemCount}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="inline-flex items-center justify-center rounded-xl border border-[#E4D8CA] p-2 text-[#2D211B] hover:bg-[#F4EFE8]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E4D8CA] bg-white px-4 py-4 space-y-2">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`block rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                isActive(item.href)
                  ? "bg-[#F4EFE8] text-[#2D211B] font-semibold"
                  : "text-[#65432F] hover:bg-[#F4EFE8]"
              }`}
            >
              {item.label}
            </Link>
          ))}

          {profile ? (
            <div className="pt-2 mt-2 border-t border-[#E4D8CA] space-y-1.5">
              <Link
                href="/account"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-2 bg-[#F4EFE8]/60"
              >
                <AvatarWithBorder
                  avatarUrl={profile.avatar_url}
                  borderUrl={profile.equipped_border?.image_url}
                  fullName={profile.full_name}
                  size="sm"
                />
                <div>
                  <p className="text-sm font-semibold text-[#2D211B]">
                    {profile.full_name}
                  </p>
                  <p className="text-xs text-[#A47756]">Customer Account</p>
                </div>
              </Link>
              <Link
                href="/account/orders"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-[#65432F] hover:bg-[#F4EFE8]"
              >
                <ShoppingBag className="h-4 w-4" /> My Orders
              </Link>
              <Link
                href="/account/profile"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-[#65432F] hover:bg-[#F4EFE8]"
              >
                <User className="h-4 w-4" /> Profile &amp; Borders
              </Link>
              {hasOwnerWorkspace && (
                <Link
                  href="/owner"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold text-white bg-[#65432F]"
                >
                  <Store className="h-4 w-4" /> Business Owner Workspace
                </Link>
              )}
              {hasStaffWorkspace && (
                <Link
                  href="/staff"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold text-[#2D211B] bg-[#F4EFE8]"
                >
                  <Briefcase className="h-4 w-4" /> Staff Workspace
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex w-full items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                {loggingOut ? "Signing out..." : "Logout"}
              </button>
            </div>
          ) : (
            <div className="pt-2 mt-2 border-t border-[#E4D8CA] grid grid-cols-2 gap-2">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl border border-[#E4D8CA] py-2.5 text-center text-sm font-medium text-[#2D211B]"
              >
                Log in
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl bg-[#2D211B] py-2.5 text-center text-sm font-semibold text-white"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
