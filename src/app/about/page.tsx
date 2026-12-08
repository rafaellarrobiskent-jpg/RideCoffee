import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Award, Briefcase, Coffee, ShieldCheck, Store } from "lucide-react";

export const metadata: Metadata = {
  title: "How RideCoffee Works",
  description:
    "Learn how RideCoffee supports independent coffee shops, staff invitations, pickup ordering, and permanent profile border rewards.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
      <div className="space-y-3">
        <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
          Platform Guide
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#2D211B]">
          How the RideCoffee Platform Works
        </h1>
        <p className="text-sm sm:text-base text-[#65432F] leading-relaxed">
          RideCoffee is built as a multi-tenant Coffee Shop Ordering and Management
          Platform. Independent coffee businesses create isolated digital storefronts
          while customers browse shops, order ahead for cash-on-pickup, and collect
          permanent profile borders.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="coffee-card p-6 space-y-2">
          <Store className="h-6 w-6 text-[#A47756]" />
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            1. Instant Business Onboarding
          </h2>
          <p className="text-sm text-[#65432F] leading-relaxed">
            Anyone can register as a Business Owner and submit their coffee shop
            profile, address, hours, and logo. New shops activate immediately with
            live public storefronts, menu catalogs, and pickup ordering — no manual
            approval required.
          </p>
        </div>

        <div className="coffee-card p-6 space-y-2">
          <Briefcase className="h-6 w-6 text-[#A47756]" />
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            2. Secure Token-Hashed Staff Invitations
          </h2>
          <p className="text-sm text-[#65432F] leading-relaxed">
            Staff cannot self-assign themselves to a coffee shop. Owners invite staff by
            email using a one-time cryptographic token stored as a SHA-256 hash.
            Accepting requires a matching verified email address.
          </p>
        </div>

        <div className="coffee-card p-6 space-y-2">
          <Coffee className="h-6 w-6 text-[#A47756]" />
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            3. Single-Shop Pickup Checkout &amp; Inventory
          </h2>
          <p className="text-sm text-[#65432F] leading-relaxed">
            Each pickup order belongs strictly to one coffee business and recalculates
            all sizes, add-ons, and promotions server-side. When staff move an order to{" "}
            <strong>Preparing</strong>, ingredient stock is deducted atomically once.
          </p>
        </div>

        <div className="coffee-card p-6 space-y-2">
          <Award className="h-6 w-6 text-[#A47756]" />
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            4. Permanent Profile Border Rewards
          </h2>
          <p className="text-sm text-[#65432F] leading-relaxed">
            When customers complete qualifying orders during a shop&apos;s published
            seasonal event, unlocked collectible borders are stored permanently in their
            account vault—never removed even after the event ends.
          </p>
        </div>
      </div>

      <div className="coffee-card p-6 flex flex-wrap items-center justify-between gap-4 bg-white">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-6 w-6 text-[#A47756]" />
          <div>
            <p className="font-semibold text-sm text-[#2D211B]">
              Ready to explore or launch your own coffee shop?
            </p>
            <p className="text-xs text-[#65432F]">
              One account supports both ordering coffee and owning businesses.
            </p>
          </div>
        </div>
        <div className="flex gap-2.5">
          <Link
            href="/businesses"
            className="rounded-xl border border-[#E4D8CA] px-4 py-2 text-xs font-semibold text-[#2D211B] hover:bg-[#F4EFE8]"
          >
            Browse Shops
          </Link>
          <Link
            href="/register?type=business_owner"
            className="rounded-xl bg-[#2D211B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#65432F]"
          >
            Register Business Owner
          </Link>
        </div>
      </div>
    </div>
  );
}
