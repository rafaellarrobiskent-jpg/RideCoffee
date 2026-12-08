"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, Loader2, Save, Upload } from "lucide-react";
import { AvatarWithBorder } from "./AvatarWithBorder";
import { useToast } from "./ToastProvider";
import { isStarterBorderId } from "@/lib/borders";
import { createClient } from "@/lib/supabase/client";
import type { Profile, UserBorder } from "@/lib/types";

interface ProfileSettingsClientProps {
  profile: Profile;
  email: string;
  ownedBorders: UserBorder[];
}

export function ProfileSettingsClient({
  profile,
  email,
  ownedBorders,
}: ProfileSettingsClientProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(profile.full_name);
  const [phoneNumber, setPhoneNumber] = useState(profile.phone_number ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? "");
  const [equippedBorderId, setEquippedBorderId] = useState<string | null>(
    profile.equipped_border_id ?? null
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const activeBorder =
    equippedBorderId === null
      ? null
      : ownedBorders.find((ub) => ub.border_id === equippedBorderId)?.border ??
        (profile.equipped_border?.id === equippedBorderId
          ? profile.equipped_border
          : null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showToast("Profile picture must be under 5 MB.", "error");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "png";
      const filePath = `avatars/${profile.id}/${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("sonatcoffee-media")
        .upload(filePath, file, { upsert: true });

      if (uploadErr) {
        showToast(
          `Upload failed (${uploadErr.message}). Ensure supabase/storage.sql is run or paste an image URL below.`,
          "error"
        );
        return;
      }

      const { data: urlData } = supabase.storage
        .from("sonatcoffee-media")
        .getPublicUrl(filePath);

      setAvatarUrl(urlData.publicUrl);
      showToast("Avatar uploaded! Click Save Changes to persist.", "success");
    } catch {
      showToast("Could not upload avatar.", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      showToast("Full name must be at least 2 characters.", "error");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone_number: phoneNumber.trim() || null,
          avatar_url: avatarUrl.trim() || null,
          equipped_border_id: equippedBorderId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not update profile.", "error");
        return;
      }

      showToast("Profile updated successfully!", "success");
      router.refresh();
    } catch {
      showToast("Network error saving profile.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left Identity Preview */}
      <div className="lg:col-span-5 space-y-6">
        <div className="coffee-card p-6 text-center space-y-4">
          <div className="flex justify-center">
            <AvatarWithBorder
              avatarUrl={avatarUrl || null}
              borderUrl={activeBorder?.image_url ?? null}
              borderName={activeBorder?.name ?? null}
              fullName={fullName}
              size="xl"
            />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#2D211B]">
              {fullName}
            </h2>
            <p className="text-xs text-[#65432F]">{email}</p>
            <p className="mt-2 text-xs text-[#7F6B5D]">
              Account Created:{" "}
              <strong>{new Date(profile.created_at).toLocaleDateString()}</strong>
            </p>
          </div>
          <div className="rounded-xl bg-[#F4EFE8] p-3 text-xs text-[#65432F]">
            <p className="font-semibold text-[#2D211B]">
              Equipped Profile Border
            </p>
            <p className="mt-0.5">
              {activeBorder ? activeBorder.name : "None equipped"}
            </p>
          </div>
        </div>

        {/* Collected Borders Quick Selector */}
        <div className="coffee-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-[#2D211B]">
              Collected Borders ({ownedBorders.length})
            </h3>
            <Link
              href="/account/rewards"
              className="text-xs font-semibold text-[#A47756] hover:text-[#2D211B]"
            >
              Open Vault
            </Link>
          </div>

          {ownedBorders.length === 0 ? (
            <p className="text-xs text-[#65432F]">
              Visit the Border Vault or complete seasonal event orders to collect
              permanent profile borders!
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setEquippedBorderId(null)}
                  className={`rounded-xl border p-2.5 text-left text-xs font-medium transition ${
                    equippedBorderId === null
                      ? "border-[#2D211B] bg-[#2D211B] text-white"
                      : "border-[#E4D8CA] text-[#65432F] hover:bg-[#F4EFE8]"
                  }`}
                >
                  No Border (Unequipped)
                </button>
                {ownedBorders.map((ub) => {
                  const isStarter = isStarterBorderId(ub.border_id);
                  return (
                    <button
                      key={ub.border_id}
                      type="button"
                      onClick={() => setEquippedBorderId(ub.border_id)}
                      className={`flex items-center gap-2.5 rounded-xl border p-2 text-left text-xs font-semibold transition ${
                        equippedBorderId === ub.border_id
                          ? "border-[#2D211B] bg-[#F4EFE8] text-[#2D211B] ring-1 ring-[#A47756]"
                          : "border-[#E4D8CA] text-[#65432F] hover:bg-[#F4EFE8]/60"
                      }`}
                    >
                      {ub.border?.image_url && (
                        <img
                          src={ub.border.image_url}
                          alt={ub.border.name}
                          className="h-7 w-7 rounded-full object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="block truncate">
                          {ub.border?.name ?? "Border"}
                        </span>
                        <span className="block text-[10px] font-medium text-[#A47756]">
                          {isStarter ? "Starter Border" : "Event-Exclusive"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#7F6B5D]">
                Click Save Profile Changes to keep your selected border, or equip
                instantly in the Border Vault.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right Edit Form */}
      <form onSubmit={handleSave} className="lg:col-span-7 coffee-card p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2 border-b border-[#E4D8CA] pb-4">
          <Award className="h-5 w-5 text-[#A47756]" />
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            Personal Information
          </h2>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]">
            Email Address (Managed by Auth)
          </label>
          <input
            type="email"
            disabled
            value={email}
            className="mt-1.5 w-full rounded-xl border border-[#E4D8CA] bg-stone-100 px-3.5 py-2.5 text-sm text-[#7F6B5D]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]">
            Full Name *
          </label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={100}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]">
            Phone Number
          </label>
          <input
            type="tel"
            maxLength={20}
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="09XX XXX XXXX"
            className="mt-1.5 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]">
            Profile Picture URL or Upload
          </label>
          <input
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/70 px-3.5 py-2 text-xs font-semibold text-[#65432F] hover:bg-[#F4EFE8]">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            <span>{uploading ? "Uploading..." : "Upload Avatar Image"}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarUpload}
              className="hidden"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#65432F] transition disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>{saving ? "Saving..." : "Save Profile Changes"}</span>
        </button>
      </form>
    </div>
  );
}
