import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Briefcase,
  Calendar,
  Coffee,
  MapPin,
  Store,
} from "lucide-react";
import { getHomeDirectoryPreview } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { configured, businesses, activeEvents } = await getHomeDirectoryPreview();

  return (
    <div className="space-y-16 pb-16">
      {/* Platform Hero */}
      <section className="border-b border-[#E4D8CA] bg-gradient-to-br from-[#2D211B] via-[#3B2A21] to-[#65432F] text-[#F4EFE8]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#A47756]/50 bg-[#A47756]/20 px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#F4EFE8]">
              <Coffee className="h-3.5 w-3.5 text-[#C19A7B]" />
              Open Multi-Business Coffee Platform
            </span>
            <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl leading-[1.1]">
              One Platform for Every{" "}
              <span className="text-[#C19A7B]">Coffee Business.</span>
            </h1>
            <p className="max-w-xl text-base text-[#E4D8CA]/90 leading-relaxed">
              RideCoffee empowers independent coffee shop owners and stalls to build
              isolated workspaces, manage drinks, staff, inventory, and seasonal
              events—while customers browse shops, customize pickup orders, and
              collect permanent profile borders.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/businesses"
                className="inline-flex items-center gap-2 rounded-xl bg-[#A47756] px-6 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#C19A7B] hover:text-[#2D211B] transition"
              >
                Explore Coffee Directory
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register?type=business_owner"
                className="inline-flex items-center gap-2 rounded-xl border border-[#C19A7B]/40 bg-white/10 px-6 py-3 text-sm font-semibold text-white hover:bg-white/20 transition"
              >
                <Store className="h-4 w-4" />
                Launch Your Coffee Shop
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-5 space-y-2 backdrop-blur-xs">
              <Store className="h-7 w-7 text-[#C19A7B]" />
              <h3 className="font-display text-lg font-semibold">
                Independent Workspaces
              </h3>
              <p className="text-xs text-[#E4D8CA]/85 leading-relaxed">
                Every coffee shop owns its isolated menu, orders, inventory, staff, and
                sales analytics.
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-5 space-y-2 sm:mt-6 backdrop-blur-xs">
              <Briefcase className="h-7 w-7 text-[#C19A7B]" />
              <h3 className="font-display text-lg font-semibold">
                Token-Hashed Staff Invites
              </h3>
              <p className="text-xs text-[#E4D8CA]/85 leading-relaxed">
                Invite baristas and managers securely via one-time cryptographic links
                verified against their email.
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-5 space-y-2 backdrop-blur-xs">
              <Coffee className="h-7 w-7 text-[#C19A7B]" />
              <h3 className="font-display text-lg font-semibold">
                Pickup-First Ordering
              </h3>
              <p className="text-xs text-[#E4D8CA]/85 leading-relaxed">
                Customize size, sugar, ice, and add-ons per shop with real-time 6-step
                pickup tracking.
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-5 space-y-2 sm:mt-6 backdrop-blur-xs">
              <Award className="h-7 w-7 text-[#C19A7B]" />
              <h3 className="font-display text-lg font-semibold">
                Permanent Profile Borders
              </h3>
              <p className="text-xs text-[#E4D8CA]/85 leading-relaxed">
                Complete event milestones to earn decorative avatar borders that remain
                in your vault forever.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Registered Coffee Businesses (Dynamic from DB, Zero Seeded Fake Shops) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
              Live Platform Directory
            </span>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#2D211B]">
              Registered Coffee Businesses
            </h2>
          </div>
          <Link
            href="/businesses"
            className="text-sm font-semibold text-[#65432F] hover:text-[#2D211B] inline-flex items-center gap-1"
          >
            Browse all shops <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {businesses.length === 0 ? (
          <div className="coffee-card p-8 sm:p-10 text-center space-y-4">
            <Store className="mx-auto h-10 w-10 text-[#A47756]" />
            <h3 className="font-display text-xl font-bold text-[#2D211B]">
              {configured
                ? "No Coffee Businesses Listed Yet"
                : "Connect Supabase to Start Onboarding Coffee Shops"}
            </h3>
            <p className="mx-auto max-w-xl text-sm text-[#65432F] leading-relaxed">
              RideCoffee launches completely clean with zero pre-registered sample
              shops. Register an account, create your coffee business, and your
              storefront goes live immediately.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link
                href="/register?type=business_owner"
                className="rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F]"
              >
                Register as Business Owner
              </Link>
              <Link
                href="/about"
                className="rounded-xl border border-[#E4D8CA] bg-white px-5 py-2.5 text-xs font-semibold text-[#65432F] hover:bg-[#F4EFE8]"
              >
                How RideCoffee Works
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {businesses.map((biz) => (
              <Link
                key={biz.id}
                href={`/businesses/${biz.slug}`}
                className="coffee-card coffee-card-hover p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3.5">
                    {biz.logo_url ? (
                      <img
                        src={biz.logo_url}
                        alt={biz.name}
                        className="h-14 w-14 rounded-2xl object-cover border border-[#E4D8CA] bg-[#F4EFE8]"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2D211B] text-[#F4EFE8]">
                        <Coffee className="h-6 w-6" />
                      </div>
                    )}
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A47756]">
                        {biz.business_type}
                      </span>
                      <h3 className="font-display text-lg font-bold text-[#2D211B]">
                        {biz.name}
                      </h3>
                    </div>
                  </div>
                  <p className="text-xs text-[#65432F] line-clamp-2 leading-relaxed">
                    {biz.description || "Independent coffee business on RideCoffee."}
                  </p>
                </div>

                <div className="border-t border-[#E4D8CA] pt-3 space-y-1 text-xs text-[#7F6B5D]">
                  <p className="flex items-center gap-1.5 truncate">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#A47756]" />
                    <span className="truncate">{biz.address}</span>
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="truncate">{biz.operating_hours}</span>
                    <span className="font-semibold text-[#2D211B] inline-flex items-center gap-1 shrink-0">
                      Visit Shop <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Active Business Events */}
      {activeEvents.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
              Seasonal Highlights
            </span>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#2D211B]">
              Active Coffee Shop Events
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {activeEvents.map((ev) => (
              <Link
                key={ev.id}
                href={ev.business ? `/businesses/${ev.business.slug}` : "/businesses"}
                className="coffee-card coffee-card-hover overflow-hidden flex flex-col sm:flex-row"
              >
                <div className="h-40 sm:h-auto sm:w-44 shrink-0 bg-[#EBE3D7]">
                  {ev.banner_url ? (
                    <img
                      src={ev.banner_url}
                      alt={ev.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#A47756]">
                      <Calendar className="h-10 w-10" />
                    </div>
                  )}
                </div>
                <div className="p-5 flex-1 space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase text-[#A47756]">
                    Hosted by {ev.business?.name ?? "Coffee Shop"}
                  </span>
                  <h3 className="font-display text-lg font-bold text-[#2D211B]">
                    {ev.title}
                  </h3>
                  <p className="text-xs text-[#65432F] line-clamp-2">
                    {ev.description}
                  </p>
                  <p className="pt-2 text-[11px] text-[#7F6B5D]">
                    Until {new Date(ev.end_date).toLocaleDateString()}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Role Architecture Strip */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="coffee-card p-8 sm:p-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-2">
            <Coffee className="h-6 w-6 text-[#A47756]" />
            <h3 className="font-display text-lg font-bold text-[#2D211B]">
              Customers
            </h3>
            <p className="text-xs text-[#65432F] leading-relaxed">
              Discover active coffee shops, customize drinks, pay cash on pickup, and
              collect permanent profile borders.
            </p>
          </div>
          <div className="space-y-2">
            <Store className="h-6 w-6 text-[#A47756]" />
            <h3 className="font-display text-lg font-bold text-[#2D211B]">
              Business Owners
            </h3>
            <p className="text-xs text-[#65432F] leading-relaxed">
              Launch and manage one or multiple independent coffee shops with full
              catalog, inventory, events, staff invitations, and storefront controls.
            </p>
          </div>
          <div className="space-y-2">
            <Briefcase className="h-6 w-6 text-[#A47756]" />
            <h3 className="font-display text-lg font-bold text-[#2D211B]">
              Invited Staff
            </h3>
            <p className="text-xs text-[#65432F] leading-relaxed">
              Accept secure email-verified invites to join one or more businesses and
              manage live pickup order queues with owner-configured permissions.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
