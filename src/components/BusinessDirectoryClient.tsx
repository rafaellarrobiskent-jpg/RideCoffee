"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, Coffee, MapPin, Search, SlidersHorizontal, Store } from "lucide-react";
import { BUSINESS_TYPES } from "@/lib/domain";
import type { Business } from "@/lib/types";

export function BusinessDirectoryClient({
  initialBusinesses,
  configured,
}: {
  initialBusinesses: Business[];
  configured: boolean;
}) {
  const [search, setSearch] = useState("");
  const [selectedType, setSelectedType] = useState("ALL");

  const availableTypes = useMemo(() => {
    const set = new Set<string>(BUSINESS_TYPES);
    for (const b of initialBusinesses) {
      if (b.business_type) set.add(b.business_type);
    }
    return Array.from(set);
  }, [initialBusinesses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialBusinesses.filter((b) => {
      if (selectedType !== "ALL" && b.business_type !== selectedType) return false;
      if (q) {
        const hay = `${b.name} ${b.description ?? ""} ${b.address} ${b.business_type}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialBusinesses, search, selectedType]);

  return (
    <div className="space-y-6">
      <div className="coffee-card p-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-7">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search coffee businesses by name, location, or specialty..."
            className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#A47756]"
          />
        </div>
        <div className="sm:col-span-5 flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#A47756] shrink-0" />
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
          >
            <option value="ALL">All Coffee Business Types</option>
            {availableTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="coffee-card p-12 text-center space-y-3">
          <Store className="mx-auto h-10 w-10 text-[#A47756]" />
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            {initialBusinesses.length === 0
              ? configured
                ? "No Active Coffee Businesses Yet"
                : "Supabase Connection Needed"
              : "No coffee shops match your filter"}
          </h2>
          <p className="text-sm text-[#65432F] max-w-lg mx-auto">
            {initialBusinesses.length === 0
              ? "Once business owners register their coffee shop, active storefronts appear here automatically."
              : "Try clearing your search text or selecting All Coffee Business Types."}
          </p>
          {initialBusinesses.length === 0 && (
            <Link
              href="/owner/onboarding"
              className="inline-block rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F]"
            >
              Register a Coffee Business
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((biz) => (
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
                <p className="text-xs text-[#65432F] line-clamp-3 leading-relaxed">
                  {biz.description || "Independent coffee shop open for pickup orders."}
                </p>
              </div>

              <div className="border-t border-[#E4D8CA] pt-3 space-y-1.5 text-xs text-[#7F6B5D]">
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#A47756] shrink-0" />
                  <span className="truncate">{biz.address}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#A47756] shrink-0" />
                  <span className="truncate">{biz.operating_hours}</span>
                </p>
                <div className="pt-1 flex justify-end">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#2D211B]">
                    Open Storefront <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
