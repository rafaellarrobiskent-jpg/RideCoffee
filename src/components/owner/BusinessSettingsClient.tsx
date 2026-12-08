"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Upload } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { BUSINESS_TYPES, generateSlug } from "@/lib/domain";
import type { Business } from "@/lib/types";

export function BusinessSettingsClient({ business }: { business: Business }) {
  const router = useRouter();
  const { showToast } = useToast();

  const [name, setName] = useState(business.name);
  const [slug, setSlug] = useState(business.slug);
  const [businessType, setBusinessType] = useState(business.business_type);
  const [logoUrl, setLogoUrl] = useState(business.logo_url ?? "");
  const [description, setDescription] = useState(business.description ?? "");
  const [address, setAddress] = useState(business.address);
  const [contactNumber, setContactNumber] = useState(business.contact_number);
  const [email, setEmail] = useState(business.email);
  const [operatingHours, setOperatingHours] = useState(business.operating_hours);
  const [isActive, setIsActive] = useState(business.is_active);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const isClosed = business.business_status === "closed";
  const canToggleStorefront = business.business_status === "approved";

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "png";
      const path = `businesses/${business.id}/logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("sonatcoffee-media")
        .upload(path, file, { upsert: true });
      if (error) {
        showToast(`Upload failed: ${error.message}`, "error");
        return;
      }
      const { data } = supabase.storage.from("sonatcoffee-media").getPublicUrl(path);
      setLogoUrl(data.publicUrl);
      showToast("Logo uploaded! Save changes to apply.", "success");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClosed) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/businesses/${business.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim(),
          business_type: businessType,
          logo_url: logoUrl.trim() || null,
          description: description.trim() || null,
          address: address.trim(),
          contact_number: contactNumber.trim(),
          email: email.trim(),
          operating_hours: operatingHours.trim(),
          is_active: canToggleStorefront ? isActive : false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not update business profile.", "error");
        return;
      }
      showToast("Business profile updated!", "success");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="coffee-card p-6 sm:p-8 space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Business Name *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Storefront Slug *
          </label>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => setSlug(generateSlug(e.target.value))}
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 font-mono text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Business Type *
          </label>
          <select
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
          >
            {BUSINESS_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Logo URL or Upload
          </label>
          <div className="mt-1 flex gap-2">
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              className="flex-1 rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
            />
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8] px-3 py-2 text-xs font-semibold text-[#65432F]">
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Contact Number *
          </label>
          <input
            type="tel"
            required
            value={contactNumber}
            onChange={(e) => setContactNumber(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Email *
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Address *
          </label>
          <input
            type="text"
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Operating Hours *
          </label>
          <input
            type="text"
            required
            value={operatingHours}
            onChange={(e) => setOperatingHours(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#65432F]">
          Description
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[#E4D8CA] p-3 text-sm outline-none focus:border-[#A47756]"
        />
      </div>

      <div className="rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/50 p-4 space-y-1.5">
        <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#2D211B] cursor-pointer">
          <input
            type="checkbox"
            checked={canToggleStorefront ? isActive : false}
            disabled={!canToggleStorefront}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 accent-[#65432F]"
          />
          Storefront Open &amp; Accepting Pickup Orders
        </label>
        <p className="text-[11px] text-[#65432F] pl-6">
          {isClosed
            ? "This business is permanently closed and cannot accept new orders."
            : !canToggleStorefront
            ? `Storefront visibility cannot be enabled while this business status is ${business.business_status}.`
            : isActive
            ? "Active — visible in the public coffee directory and open for pickup checkout. Uncheck and save to temporarily pause your storefront."
            : "Paused — hidden from the public coffee directory with checkout disabled. Check and save whenever you are ready to reopen."}
        </p>
      </div>

      <div>
        <button
          type="submit"
          disabled={saving || isClosed}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>{isClosed ? "Read-Only (Business Closed)" : "Save Business Profile"}</span>
        </button>
      </div>
    </form>
  );
}
