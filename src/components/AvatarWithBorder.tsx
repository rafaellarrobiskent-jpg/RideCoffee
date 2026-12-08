import React from "react";
import { User } from "lucide-react";

interface AvatarWithBorderProps {
  avatarUrl?: string | null;
  borderUrl?: string | null;
  borderName?: string | null;
  fullName?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
}

const SIZE_MAP = {
  sm: { outer: "h-10 w-10", inner: "h-7 w-7", icon: "h-4 w-4", text: "text-xs" },
  md: { outer: "h-14 w-14", inner: "h-10 w-10", icon: "h-5 w-5", text: "text-xs" },
  lg: { outer: "h-24 w-24", inner: "h-[4.25rem] w-[4.25rem]", icon: "h-8 w-8", text: "text-base" },
  xl: { outer: "h-32 w-32", inner: "h-24 w-24", icon: "h-10 w-10", text: "text-xl" },
};

export function AvatarWithBorder({
  avatarUrl,
  borderUrl,
  borderName,
  fullName,
  size = "md",
}: AvatarWithBorderProps) {
  const dims = SIZE_MAP[size];
  const initials = (fullName || "S")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 ${dims.outer}`}
      title={borderName ? `Equipped border: ${borderName}` : fullName ?? "Profile"}
    >
      {borderUrl ? (
        <img
          src={borderUrl}
          alt={borderName ?? "Profile border"}
          className="absolute inset-0 h-full w-full rounded-full object-cover ring-1 ring-[#C89D5C]/40 shadow-sm"
        />
      ) : (
        <div className="absolute inset-0 rounded-full border-2 border-[#E4D8CA] bg-[#F4EFE8]" />
      )}
      <div
        className={`relative z-10 flex items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#2D211B] text-white shadow-sm ${dims.inner}`}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={fullName ?? "User avatar"}
            className="h-full w-full object-cover"
          />
        ) : initials ? (
          <span className={`${dims.text} font-bold tracking-wider`}>{initials}</span>
        ) : (
          <User className={dims.icon} />
        )}
      </div>
    </div>
  );
}
