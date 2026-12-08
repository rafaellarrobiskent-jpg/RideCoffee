"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Store, Upload } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { BUSINESS_TYPES, generateSlug } from "@/lib/domain";

export function BusinessOnboardingForm({
  userId,
  defaultEmail,
}: {
  userId: string;
  defaultEmail: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [businessType, setBusinessType] = useState(BUSINESS_TYPES[0]);
  const [logoUrl, setLogoUrl] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [email, setEmail] = useState(defaultEmail);
  const [operatingHours, setOperatingHours] = useState("Daily, 7:00 AM - 9:00 PM");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugTouched) {
      setSlug(generateSlug(val));
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast("Business logo must be under 5 MB.", "error");
      return;
    }
    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "png";
      const path = `onboarding-logos/${userId}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("sonatcoffee-media")
        .upload(path, file, { upsert: true });

      if (error) {
        showToast(
          `Logo upload failed (${error.message}). Run supabase/storage.sql or paste a logo URL.`,
          "error"
        );
        return;
      }

      const { data } = supabase.storage.from("sonatcoffee-media").getPublicUrl(path);
      setLogoUrl(data.publicUrl);
      showToast("Logo uploaded!", "success");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/businesses", {
        method: "POST",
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not create business.");
        return;
      }

      showToast(
        "Coffee business registered and activated! Your storefront is now live.",
        "success"
      );
      router.push(`/owner/businesses/${data.business.id}/dashboard`);
      router.refresh();
    } catch {
      setErrorMsg("Network error submitting business registration.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="coffee-card p-6 sm:p-8 space-y-5">
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Coffee Business Name *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g., Highland Roast Cafe"
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Unique Storefront URL Slug *
          </label>
          <div className="mt-1 flex items-center rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/50 px-3">
            <span className="text-xs text-[#7F6B5D]">/businesses/</span>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(generateSlug(e.target.value));
              }}
              className="w-full bg-transparent py-2.5 pl-1 text-sm font-mono outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Business Type *
          </label>
          <select
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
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
            Business Logo URL or Upload
          </label>
          <div className="mt-1 flex gap-2">
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://..."
              className="flex-1 rounded-xl border border-[#E4D8CA] px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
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
                onChange={handleLogoUpload}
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
            placeholder="09XX XXX XXXX"
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Business Contact Email *
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-[#65432F]">
            Pickup Address *
          </label>
          <input
            type="text"
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, Barangay, City"
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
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
            className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#65432F]">
          Business Description
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Tell customers about your beans, specialty drinks, and pickup counter..."
          className="mt-1 w-full rounded-xl border border-[#E4D8CA] p-3 text-sm outline-none focus:border-[#A47756]"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#65432F] disabled:opacity-60"
      >
        {submitting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Store className="h-4 w-4" />
        )}
        <span>{submitting ? "Creating Workspace..." : "Create Coffee Business"}</span>
      </button>
    </form>
  );
}
