import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Coffee, Mail, MapPin, Phone } from "lucide-react";
import { getBusinessStorefrontData } from "@/lib/queries";
import { StorefrontClient } from "@/components/StorefrontClient";

export const dynamic = "force-dynamic";

export default async function BusinessStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getBusinessStorefrontData(slug);

  if (!data.configured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-14">
        <div className="coffee-card p-8 text-center text-sm text-[#65432F]">
          Configure Supabase credentials to load storefronts.
        </div>
      </div>
    );
  }

  if (!data.business) {
    notFound();
  }

  const biz = data.business;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <Link
        href="/businesses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#65432F] hover:text-[#2D211B]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Business Directory
      </Link>

      {/* Storefront Header */}
      <div className="coffee-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-5">
          {biz.logo_url ? (
            <img
              src={biz.logo_url}
              alt={biz.name}
              className="h-20 w-20 rounded-2xl object-cover border border-[#E4D8CA] bg-[#F4EFE8] shrink-0"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#2D211B] text-[#F4EFE8] shrink-0">
              <Coffee className="h-9 w-9" />
            </div>
          )}
          <div className="space-y-1.5">
            <span className="inline-block rounded-full bg-[#F4EFE8] px-3 py-0.5 text-xs font-semibold text-[#A47756]">
              {biz.business_type}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#2D211B]">
              {biz.name}
            </h1>
            <p className="text-sm text-[#65432F] max-w-2xl leading-relaxed">
              {biz.description || "Independent coffee shop open for pickup orders."}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F4EFE8]/70 p-4 text-xs text-[#65432F] space-y-2 md:min-w-[260px]">
          <p className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#A47756] shrink-0" />
            <span>{biz.address}</span>
          </p>
          <p className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#A47756] shrink-0" />
            <span>{biz.operating_hours}</span>
          </p>
          <p className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-[#A47756] shrink-0" />
            <span>{biz.contact_number}</span>
          </p>
          <p className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#A47756] shrink-0" />
            <span>{biz.email}</span>
          </p>
        </div>
      </div>

      <StorefrontClient
        business={biz}
        categories={data.categories}
        products={data.products}
        events={data.events}
        promotions={data.promotions}
        eventRewards={data.eventRewards}
      />
    </div>
  );
}
