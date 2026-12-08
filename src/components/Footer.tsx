import React from "react";
import Link from "next/link";
import { Coffee, Store, ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-[#E4D8CA] bg-[#2D211B] text-[#F4EFE8]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#A47756] text-white">
                <Coffee className="h-5 w-5" />
              </span>
              <span className="font-display text-xl font-bold tracking-tight">
                RideCoffee
              </span>
            </div>
            <p className="max-w-md text-sm text-[#E4D8CA]/90 leading-relaxed">
              An open multi-business coffee ordering and shop management platform.
              Independent coffee shop owners run isolated workspaces while customers
              discover shops, order for pickup, and collect permanent profile borders.
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <h4 className="font-semibold uppercase tracking-wider text-[#C19A7B] text-xs">
              Customers
            </h4>
            <ul className="space-y-2 text-[#E4D8CA]">
              <li>
                <Link href="/businesses" className="hover:text-white transition">
                  Coffee Business Directory
                </Link>
              </li>
              <li>
                <Link href="/account/orders" className="hover:text-white transition">
                  My Pickup Orders
                </Link>
              </li>
              <li>
                <Link href="/account/rewards" className="hover:text-white transition">
                  Collectible Border Vault
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-white transition">
                  How RideCoffee Works
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <h4 className="font-semibold uppercase tracking-wider text-[#C19A7B] text-xs">
              Coffee Shop Owners
            </h4>
            <ul className="space-y-2 text-[#E4D8CA]">
              <li className="flex items-center gap-2">
                <Store className="h-4 w-4 shrink-0 text-[#A47756]" />
                <Link href="/owner/onboarding" className="hover:text-white transition">
                  Register Your Coffee Shop
                </Link>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#A47756]" />
                <Link href="/staff" className="hover:text-white transition">
                  Staff Workspace Portal
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-[#C19A7B]">
          <p>© {new Date().getFullYear()} RideCoffee Multi-Business Platform.</p>
          <p>Isolated Multi-Tenant PostgreSQL + Row Level Security</p>
        </div>
      </div>
    </footer>
  );
}
