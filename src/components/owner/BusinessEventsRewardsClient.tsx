"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Award, Calendar, Loader2, Plus, Sparkles, Tag, Trash2 } from "lucide-react";
import { EventStatusBadge } from "@/components/StatusBadge";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { formatCurrency } from "@/lib/domain";
import type {
  DiscountType,
  EventRecord,
  EventReward,
  EventStatus,
  ProfileBorder,
  Promotion,
} from "@/lib/types";

export function BusinessEventsRewardsClient({
  businessId,
  initialEvents,
  initialPromotions,
  initialBorders,
  initialRewards,
}: {
  businessId: string;
  initialEvents: EventRecord[];
  initialPromotions: Promotion[];
  initialBorders: ProfileBorder[];
  initialRewards: EventReward[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [events, setEvents] = useState<EventRecord[]>(initialEvents);
  const [promotions, setPromotions] = useState<Promotion[]>(initialPromotions);
  const [borders, setBorders] = useState<ProfileBorder[]>(initialBorders);
  const [rewards, setRewards] = useState<EventReward[]>(initialRewards);

  // Event form
  const [evTitle, setEvTitle] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [evStart, setEvStart] = useState("");
  const [evEnd, setEvEnd] = useState("");
  const [evStatus, setEvStatus] = useState<EventStatus>("published");
  const [savingEv, setSavingEv] = useState(false);

  // Promotion form
  const [promoName, setPromoName] = useState("");
  const [promoEventId, setPromoEventId] = useState("");
  const [promoType, setPromoType] = useState<DiscountType>("percentage");
  const [promoVal, setPromoVal] = useState("10");
  const [promoMin, setPromoMin] = useState("0");
  const [promoMax, setPromoMax] = useState("");
  const [promoLimit, setPromoLimit] = useState("");
  const [promoStart, setPromoStart] = useState("");
  const [promoEnd, setPromoEnd] = useState("");
  const [savingPromo, setSavingPromo] = useState(false);

  // Custom business border form
  const [borderName, setBorderName] = useState("");
  const [borderDesc, setBorderDesc] = useState("");
  const [borderImg, setBorderImg] = useState("");
  const [savingBorder, setSavingBorder] = useState(false);

  // Event reward form
  const [rwEventId, setRwEventId] = useState(initialEvents[0]?.id ?? "");
  const [rwBorderId, setRwBorderId] = useState(initialBorders[0]?.id ?? "");
  const [rwReqOrders, setRwReqOrders] = useState("1");
  const [savingRw, setSavingRw] = useState(false);

  const [deleteRewardTarget, setDeleteRewardTarget] = useState<EventReward | null>(
    null
  );

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEv(true);
    try {
      const res = await fetch(`/api/businesses/${businessId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: evTitle.trim(),
          description: evDesc.trim() || null,
          start_date: evStart,
          end_date: evEnd,
          event_status: evStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not create event.", "error");
        return;
      }
      setEvents((prev) => [data.event, ...prev]);
      if (!rwEventId) setRwEventId(data.event.id);
      setEvTitle("");
      setEvDesc("");
      showToast("Seasonal event saved!", "success");
      router.refresh();
    } finally {
      setSavingEv(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPromo(true);
    try {
      const res = await fetch(`/api/businesses/${businessId}/promotions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: promoName.trim(),
          event_id: promoEventId || null,
          discount_type: promoType,
          discount_value: Number(promoVal),
          minimum_order_amount: Number(promoMin || 0),
          maximum_discount: promoMax.trim() ? Number(promoMax) : null,
          usage_limit: promoLimit.trim() ? Number(promoLimit) : null,
          start_date: promoStart,
          end_date: promoEnd,
          is_active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not create promotion.", "error");
        return;
      }
      setPromotions((prev) => [data.promotion, ...prev]);
      setPromoName("");
      showToast("Promotion created!", "success");
      router.refresh();
    } finally {
      setSavingPromo(false);
    }
  };

  const handleCreateBorder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBorder(true);
    try {
      const res = await fetch(`/api/businesses/${businessId}/rewards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: borderName.trim(),
          description: borderDesc.trim() || null,
          image_url: borderImg.trim(),
          is_active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not create profile border.", "error");
        return;
      }
      setBorders((prev) => [data.border, ...prev]);
      if (!rwBorderId) setRwBorderId(data.border.id);
      setBorderName("");
      setBorderDesc("");
      setBorderImg("");
      showToast("Custom shop border design added!", "success");
      router.refresh();
    } finally {
      setSavingBorder(false);
    }
  };

  const handleCreateReward = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRw(true);
    try {
      const res = await fetch(`/api/businesses/${businessId}/rewards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "event_reward",
          event_id: rwEventId,
          profile_border_id: rwBorderId,
          required_completed_orders: Number(rwReqOrders),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not create reward rule.", "error");
        return;
      }
      setRewards((prev) => [data.eventReward, ...prev]);
      showToast("Event border reward milestone configured!", "success");
      router.refresh();
    } finally {
      setSavingRw(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Events */}
      <section className="space-y-4">
        <form onSubmit={handleCreateEvent} className="coffee-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-[#A47756]" />
            <h2 className="font-display text-lg font-bold text-[#2D211B]">
              Create Business Event
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              type="text"
              required
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Event title (e.g., Holiday Brew Fest)"
              className="rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm"
            />
            <select
              value={evStatus}
              onChange={(e) => setEvStatus(e.target.value as EventStatus)}
              className="rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2 text-sm"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
            <input
              type="datetime-local"
              required
              value={evStart}
              onChange={(e) => setEvStart(e.target.value)}
              className="rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm"
            />
            <input
              type="datetime-local"
              required
              value={evEnd}
              onChange={(e) => setEvEnd(e.target.value)}
              className="rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm"
            />
          </div>
          <textarea
            rows={2}
            value={evDesc}
            onChange={(e) => setEvDesc(e.target.value)}
            placeholder="Event description..."
            className="w-full rounded-xl border border-[#E4D8CA] p-3 text-sm"
          />
          <button
            type="submit"
            disabled={savingEv}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F]"
          >
            {savingEv ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span>Save Event</span>
          </button>
        </form>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {events.map((ev) => (
            <div key={ev.id} className="coffee-card p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#2D211B]">
                  {ev.title}
                </h3>
                <EventStatusBadge status={ev.event_status} />
              </div>
              <p className="text-xs text-[#65432F]">{ev.description}</p>
              <p className="text-[11px] text-[#7F6B5D]">
                {new Date(ev.start_date).toLocaleDateString()} –{" "}
                {new Date(ev.end_date).toLocaleDateString()}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Promotions */}
      <section className="space-y-4">
        <form onSubmit={handleCreatePromo} className="coffee-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-[#A47756]" />
            <h2 className="font-display text-lg font-bold text-[#2D211B]">
              Create Shop Promotion
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={promoName}
              onChange={(e) => setPromoName(e.target.value)}
              placeholder="Promo name (e.g., Opening 15% Off)"
              className="rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm"
            />
            <select
              value={promoEventId}
              onChange={(e) => setPromoEventId(e.target.value)}
              className="rounded-xl border border-[#E4D8CA] bg-white px-3 py-2 text-sm"
            >
              <option value="">Standalone Promo</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
            <select
              value={promoType}
              onChange={(e) => setPromoType(e.target.value as DiscountType)}
              className="rounded-xl border border-[#E4D8CA] bg-white px-3 py-2 text-sm"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed_amount">Fixed Amount (PHP)</option>
            </select>

            <input
              type="number"
              step="0.01"
              min="0.01"
              max={promoType === "percentage" ? 100 : undefined}
              required
              value={promoVal}
              onChange={(e) => setPromoVal(e.target.value)}
              placeholder="Discount value"
              className="rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              value={promoMin}
              onChange={(e) => setPromoMin(e.target.value)}
              placeholder="Min order amount"
              className="rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="1"
              min="1"
              value={promoLimit}
              onChange={(e) => setPromoLimit(e.target.value)}
              placeholder="Usage limit (optional)"
              className="rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              value={promoMax}
              onChange={(e) => setPromoMax(e.target.value)}
              placeholder="Max discount cap (optional)"
              className="rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm"
            />
            <input
              type="datetime-local"
              required
              value={promoStart}
              onChange={(e) => setPromoStart(e.target.value)}
              className="rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm"
            />
            <input
              type="datetime-local"
              required
              value={promoEnd}
              onChange={(e) => setPromoEnd(e.target.value)}
              className="rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={savingPromo}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F]"
          >
            {savingPromo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span>Create Promotion</span>
          </button>
        </form>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {promotions.map((p) => (
            <div key={p.id} className="coffee-card p-4 text-xs space-y-1">
              <p className="font-display text-base font-bold text-[#2D211B]">
                {p.name}
              </p>
              <p className="text-[#65432F]">
                {p.discount_type === "percentage"
                  ? `${p.discount_value}% off`
                  : `${formatCurrency(Number(p.discount_value))} off`}{" "}
                • Min {formatCurrency(Number(p.minimum_order_amount))}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Collectible Border Designs + Event Reward Rules */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={handleCreateBorder} className="coffee-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#A47756]" />
            <h2 className="font-display text-lg font-bold text-[#2D211B]">
              Create Shop Profile Border
            </h2>
          </div>
          <input
            type="text"
            required
            value={borderName}
            onChange={(e) => setBorderName(e.target.value)}
            placeholder="Border name (e.g., Roaster Founder Halo)"
            className="w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm"
          />
          <input
            type="url"
            required
            value={borderImg}
            onChange={(e) => setBorderImg(e.target.value)}
            placeholder="Border image URL (https://...)"
            className="w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm"
          />
          <input
            type="text"
            value={borderDesc}
            onChange={(e) => setBorderDesc(e.target.value)}
            placeholder="Border description..."
            className="w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={savingBorder}
            className="inline-flex items-center gap-2 rounded-xl bg-[#65432F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2D211B]"
          >
            {savingBorder ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span>Add Border Design</span>
          </button>
        </form>

        <form onSubmit={handleCreateReward} className="coffee-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[#A47756]" />
            <h2 className="font-display text-lg font-bold text-[#2D211B]">
              Attach Border Reward to Event
            </h2>
          </div>
          <select
            value={rwEventId}
            onChange={(e) => setRwEventId(e.target.value)}
            className="w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2 text-sm"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title} ({ev.event_status})
              </option>
            ))}
          </select>
          <select
            value={rwBorderId}
            onChange={(e) => setRwBorderId(e.target.value)}
            className="w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2 text-sm"
          >
            {borders.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} {b.business_id ? "(Shop Border)" : "(Global Template)"}
              </option>
            ))}
          </select>
          <div>
            <label className="block text-xs font-semibold text-[#65432F]">
              Completed Orders Required During Event
            </label>
            <input
              type="number"
              min="0"
              required
              value={rwReqOrders}
              onChange={(e) => setRwReqOrders(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingRw || events.length === 0 || borders.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-50"
          >
            {savingRw ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span>Configure Event Reward</span>
          </button>
        </form>
      </section>

      {rewards.length > 0 && (
        <div className="coffee-card p-6 space-y-3">
          <h3 className="font-display text-lg font-bold text-[#2D211B]">
            Configured Event Border Rewards ({rewards.length})
          </h3>
          <div className="divide-y divide-[#E4D8CA]">
            {rewards.map((rw) => (
              <div
                key={rw.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-bold text-[#2D211B]">
                    {rw.profile_border?.name} ← {rw.event?.title}
                  </p>
                  <p className="text-[#65432F]">
                    Unlocks permanently after {rw.required_completed_orders} completed
                    order(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteRewardTarget(rw)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-rose-700 hover:bg-rose-50 font-semibold"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteRewardTarget)}
        title="Remove this event reward rule?"
        description="Unlocked borders already owned by customers stay permanently in their vaults."
        confirmLabel="Remove"
        onCancel={() => setDeleteRewardTarget(null)}
        onConfirm={async () => {
          if (deleteRewardTarget) {
            const res = await fetch(
              `/api/businesses/${businessId}/rewards/${deleteRewardTarget.id}`,
              { method: "DELETE" }
            );
            if (res.ok) {
              setRewards((prev) =>
                prev.filter((r) => r.id !== deleteRewardTarget.id)
              );
              showToast("Event reward removed.", "info");
              router.refresh();
            }
          }
          setDeleteRewardTarget(null);
        }}
      />
    </div>
  );
}
