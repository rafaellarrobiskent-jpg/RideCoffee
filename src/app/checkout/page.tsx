"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2, Store, Wallet } from "lucide-react";
import { useCart } from "@/components/CartContext";
import { useToast } from "@/components/ToastProvider";
import {
  calculateCartItemLineTotal,
  calculateCartSummary,
  formatCurrency,
} from "@/lib/domain";
import type { Promotion } from "@/lib/types";

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { items, activeBusiness, isHydrated, clearCart } = useCart();
  const { showToast } = useToast();

  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [selectedPromoId, setSelectedPromoId] = useState(
    searchParams.get("promo") ?? ""
  );
  const [customerNotes, setCustomerNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!activeBusiness?.id) return;
    fetch(`/api/promotions?business_id=${encodeURIComponent(activeBusiness.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.promotions)) {
          setPromotions(data.promotions);
        }
      })
      .catch(() => {});
  }, [activeBusiness?.id]);

  const selectedPromo = useMemo(
    () => promotions.find((p) => p.id === selectedPromoId) ?? null,
    [promotions, selectedPromoId]
  );

  const summary = useMemo(
    () => calculateCartSummary(items, selectedPromo),
    [items, selectedPromo]
  );

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (items.length === 0 || !activeBusiness) {
      setErrorMsg("Your cart is empty.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        business_id: activeBusiness.id,
        promotion_id:
          selectedPromoId && summary.eligible ? selectedPromoId : null,
        customer_notes: customerNotes.trim() || null,
        items: items.map((item) => ({
          product_id: item.product_id,
          product_size_id: item.product_size_id,
          quantity: item.quantity,
          sugar_level: item.sugar_level,
          ice_level: item.ice_level,
          addons: item.addons.map((a) => ({
            add_on_id: a.add_on_id,
            quantity: a.quantity,
          })),
        })),
      };

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          router.push("/login?next=/checkout");
          return;
        }
        setErrorMsg(data.error || "Could not submit your pickup order.");
        return;
      }

      clearCart();
      showToast(`Order ${data.order.order_number} placed!`, "success");
      router.push(`/account/orders/${data.order.order_id}`);
      router.refresh();
    } catch {
      setErrorMsg("Network error while placing order.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isHydrated) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-14 text-center text-sm text-[#65432F]">
        Preparing checkout...
      </div>
    );
  }

  if (items.length === 0 || !activeBusiness) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14">
        <div className="coffee-card p-10 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#2D211B]">
            Nothing to check out yet
          </h1>
          <p className="text-sm text-[#65432F]">
            Browse active coffee businesses and add drinks to your cart first.
          </p>
          <Link
            href="/businesses"
            className="inline-block rounded-xl bg-[#2D211B] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Browse Coffee Directory
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <Link
        href="/cart"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#65432F] hover:text-[#2D211B]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Cart
      </Link>

      <div>
        <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
          Ordering From {activeBusiness.name}
        </span>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#2D211B]">
          Review &amp; Submit Pickup Order
        </h1>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handlePlaceOrder}
        className="grid grid-cols-1 gap-8 lg:grid-cols-12"
      >
        <div className="lg:col-span-7 space-y-6">
          <div className="coffee-card p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#2D211B]">
              Fulfillment &amp; Payment
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#A47756] bg-[#F4EFE8]/60 p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#65432F]">
                  <Store className="h-4 w-4 text-[#A47756]" />
                  In-Store Pickup
                </div>
                <p className="text-xs text-[#65432F]">
                  Pick up directly at {activeBusiness.name}&apos;s counter.
                </p>
              </div>
              <div className="rounded-xl border border-[#A47756] bg-[#F4EFE8]/60 p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#65432F]">
                  <Wallet className="h-4 w-4 text-[#A47756]" />
                  Cash Upon Pickup
                </div>
                <p className="text-xs text-[#65432F]">
                  Pay in cash when your order reaches Ready for Pickup.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]">
                Order Notes (Optional)
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
                placeholder="Optional barista instructions..."
                className="mt-1.5 w-full rounded-xl border border-[#E4D8CA] bg-white p-3 text-sm outline-none focus:border-[#A47756]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#65432F]">
                Shop Promotion
              </label>
              <select
                value={selectedPromoId}
                onChange={(e) => setSelectedPromoId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#A47756]"
              >
                <option value="">No promotion</option>
                {promotions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Min. {formatCurrency(Number(p.minimum_order_amount))})
                  </option>
                ))}
              </select>
              {selectedPromo && !summary.eligible && summary.reason && (
                <p className="mt-2 text-xs text-amber-800">{summary.reason}</p>
              )}
            </div>
          </div>

          <div className="coffee-card p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#2D211B]">
              Order Items ({items.length})
            </h2>
            <div className="divide-y divide-[#E4D8CA]">
              {items.map((item) => (
                <div key={item.cart_key} className="py-3 flex justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-[#2D211B]">
                      {item.quantity}× {item.product_name} ({item.size_name})
                    </p>
                    <p className="text-xs text-[#65432F]">
                      Sugar {item.sugar_level} • {item.ice_level}
                    </p>
                    {item.addons.length > 0 && (
                      <p className="text-xs text-[#7F6B5D]">
                        Add-ons:{" "}
                        {item.addons
                          .map((a) => `${a.quantity}× ${a.name}`)
                          .join(", ")}
                      </p>
                    )}
                  </div>
                  <p className="text-sm font-bold text-[#2D211B] whitespace-nowrap">
                    {formatCurrency(calculateCartItemLineTotal(item))}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="coffee-card p-6 space-y-5 sticky top-24">
            <h2 className="font-display text-xl font-bold text-[#2D211B]">
              Checkout Summary
            </h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-[#65432F]">
                <span>Subtotal</span>
                <span>{formatCurrency(summary.subtotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span>-{formatCurrency(summary.discount)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E4D8CA] pt-3 text-lg font-bold text-[#2D211B]">
                <span>Total (Cash on Pickup)</span>
                <span>{formatCurrency(summary.total)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D211B] py-3.5 text-sm font-semibold text-white hover:bg-[#65432F] transition disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>
                {submitting ? "Placing Order..." : "Confirm Pickup Order"}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-14 text-center text-sm text-[#65432F]">
          Loading checkout...
        </div>
      }
    >
      <CheckoutContent />
    </React.Suspense>
  );
}
