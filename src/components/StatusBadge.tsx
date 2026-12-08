import React from "react";
import type { BusinessStatus, EventStatus, OrderStatus } from "@/lib/types";

const ORDER_BADGE_MAP: Record<OrderStatus, string> = {
  Pending: "bg-amber-50 text-amber-800 border-amber-200",
  Accepted: "bg-sky-50 text-sky-800 border-sky-200",
  Preparing: "bg-[#F4EFE8] text-[#65432F] border-[#A47756]/50",
  "Ready for Pickup": "bg-indigo-50 text-indigo-800 border-indigo-200",
  Completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Cancelled: "bg-rose-50 text-rose-800 border-rose-200",
};

const EVENT_BADGE_MAP: Record<EventStatus, string> = {
  draft: "bg-stone-100 text-stone-700 border-stone-300",
  published: "bg-emerald-50 text-emerald-800 border-emerald-200",
  archived: "bg-amber-50 text-amber-800 border-amber-200",
};

const BUSINESS_BADGE_MAP: Record<BusinessStatus, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  rejected: "bg-rose-50 text-rose-800 border-rose-200",
  suspended: "bg-stone-200 text-stone-800 border-stone-300",
  closed: "bg-stone-900 text-stone-100 border-stone-900",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const cls =
    ORDER_BADGE_MAP[status] ?? "bg-stone-100 text-stone-700 border-stone-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}
    >
      {status}
    </span>
  );
}

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const cls =
    EVENT_BADGE_MAP[status] ?? "bg-stone-100 text-stone-700 border-stone-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize whitespace-nowrap ${cls}`}
    >
      {status}
    </span>
  );
}

export function BusinessStatusBadge({ status }: { status: BusinessStatus }) {
  const cls =
    BUSINESS_BADGE_MAP[status] ?? "bg-stone-100 text-stone-700 border-stone-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize whitespace-nowrap ${cls}`}
    >
      {status}
    </span>
  );
}
