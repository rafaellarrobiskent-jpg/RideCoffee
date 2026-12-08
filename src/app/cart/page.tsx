"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Coffee,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
} from "lucide-react";
import { useCart } from "@/components/CartContext";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import {
  calculateCartItemLineTotal,
  calculateCartSummary,
  formatCurrency,
} from "@/lib/domain";
import type { Promotion } from "@/lib/types";

export default function CartPage() {
  const router = useRouter();
  const { items, activeBusiness, isHydrated, updateQuantity, removeItem } = useCart();
  const { showToast } = useToast();

  const activeBusinessId = activeBusiness?.id ?? "";
  const [promoState, setPromoState] = useState<{
    businessId: string;
    items: Promotion[];
  }>({ businessId: "", items: [] });
  const [selectedPromoId, setSelectedPromoId] = useState<string>("");
  const [removeTargetKey, setRemoveTargetKey] = useState<string | null>(null);

  useEffect(() => {
    if (!activeBusinessId) return;
    let cancelled = false;
    fetch(`/api/promotions?business_id=${encodeURIComponent(activeBusinessId)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data.promotions)) {
          setPromoState({ businessId: activeBusinessId, items: data.promotions });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeBusinessId]);

  const promotions = useMemo(
    () =>
      activeBusinessId && promoState.businessId === activeBusinessId
        ? promoState.items
        : [],
    [activeBusinessId, promoState]
  );

  const selectedPromo = useMemo(
    () => promotions.find((p) => p.id === selectedPromoId) ?? null,
    [promotions, selectedPromoId]
  );

  const summary = useMemo(
    () => calculateCartSummary(items, selectedPromo),
    [items, selectedPromo]
  );

  if (!isHydrated) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-14 text-center text-sm text-[#65432F]">
        Loading your coffee cart...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
            Single-Shop Pickup Cart
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#2D211B]">
            Your Shopping Cart
          </h1>
          {activeBusiness && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#65432F]">
              <Store className="h-3.5 w-3.5 text-[#A47756]" />
              Ordering from:{" "}
              <Link
                href={`/businesses/${activeBusiness.slug}`}
                className="underline hover:text-[#2D211B]"
              >
                {activeBusiness.name}
              </Link>
            </p>
          )}
        </div>
        <Link
          href={activeBusiness ? `/businesses/${activeBusiness.slug}` : "/businesses"}
          className="rounded-xl border border-[#E4D8CA] bg-white px-4 py-2 text-xs font-semibold text-[#65432F] hover:bg-[#F4EFE8]"
        >
          {activeBusiness ? "+ Add More from This Shop" : "Browse Coffee Shops"}
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="coffee-card p-12 text-center space-y-4">
          <ShoppingBag className="mx-auto h-12 w-12 text-[#A47756]" />
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            Your cart is empty
          </h2>
          <p className="text-sm text-[#65432F]">
            Explore registered coffee businesses and customize drinks for pickup.
          </p>
          <Link
            href="/businesses"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#65432F]"
          >
            Browse Coffee Directory <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            {items.map((item) => {
              const lineTotal = calculateCartItemLineTotal(item);
              return (
                <div
                  key={item.cart_key}
                  className="coffee-card p-4 sm:p-5 flex flex-col sm:flex-row gap-4"
                >
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#EBE3D7]">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.product_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#A47756]">
                        <Coffee className="h-8 w-8" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#2D211B]">
                          {item.product_name}
                        </h3>
                        <p className="text-xs font-medium text-[#65432F]">
                          Size: {item.size_name} ({formatCurrency(item.unit_price)}) •
                          Sugar: {item.sugar_level} • {item.ice_level}
                        </p>
                      </div>
                      <p className="text-base font-bold text-[#2D211B] whitespace-nowrap">
                        {formatCurrency(lineTotal)}
                      </p>
                    </div>

                    {item.addons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {item.addons.map((addon) => (
                          <span
                            key={addon.add_on_id}
                            className="rounded-lg bg-[#F4EFE8] px-2 py-0.5 text-[11px] text-[#65432F]"
                          >
                            +{addon.quantity}× {addon.name} (
                            {formatCurrency(addon.additional_price)})
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="inline-flex items-center rounded-xl border border-[#E4D8CA] bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.cart_key, item.quantity - 1)
                          }
                          aria-label="Decrease quantity"
                          className="p-1.5 text-[#2D211B] hover:bg-[#F4EFE8]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-bold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.cart_key, item.quantity + 1)
                          }
                          aria-label="Increase quantity"
                          className="p-1.5 text-[#2D211B] hover:bg-[#F4EFE8]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setRemoveTargetKey(item.cart_key)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:text-rose-900"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-4">
            <div className="coffee-card p-6 space-y-5 sticky top-24">
              <h2 className="font-display text-xl font-bold text-[#2D211B]">
                Order Summary
              </h2>

              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#65432F]">
                  <Tag className="h-3.5 w-3.5 text-[#A47756]" />
                  Shop Promotion
                </label>
                <select
                  value={selectedPromoId}
                  onChange={(e) => setSelectedPromoId(e.target.value)}
                  className="w-full rounded-xl border border-[#E4D8CA] bg-white px-3 py-2 text-xs sm:text-sm text-[#2D211B] outline-none focus:border-[#A47756]"
                >
                  <option value="">No promotion selected</option>
                  {promotions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (
                      {p.discount_type === "percentage"
                        ? `${p.discount_value}% off`
                        : `${formatCurrency(Number(p.discount_value))} off`}
                      )
                    </option>
                  ))}
                </select>
                {selectedPromo && !summary.eligible && summary.reason && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    {summary.reason}
                  </p>
                )}
              </div>

              <div className="space-y-2 border-t border-[#E4D8CA] pt-4 text-sm">
                <div className="flex justify-between text-[#65432F]">
                  <span>Subtotal</span>
                  <span>{formatCurrency(summary.subtotal)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Promotion Discount</span>
                  <span>-{formatCurrency(summary.discount)}</span>
                </div>
                <div className="flex justify-between border-t border-[#E4D8CA] pt-3 text-base font-bold text-[#2D211B]">
                  <span>Estimated Total</span>
                  <span>{formatCurrency(summary.total)}</span>
                </div>
                <p className="text-[11px] text-[#7F6B5D]">
                  Server validates prices and promotions at checkout. Payment: Cash upon
                  Pickup.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const promoQuery =
                    selectedPromoId && summary.eligible
                      ? `?promo=${encodeURIComponent(selectedPromoId)}`
                      : "";
                  router.push(`/checkout${promoQuery}`);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D211B] py-3 text-sm font-semibold text-white hover:bg-[#65432F] transition"
              >
                Proceed to Checkout <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTargetKey)}
        title="Remove drink from cart?"
        description="This item will be removed from your cart."
        confirmLabel="Remove"
        onCancel={() => setRemoveTargetKey(null)}
        onConfirm={() => {
          if (removeTargetKey) {
            removeItem(removeTargetKey);
            showToast("Item removed from cart.", "info");
          }
          setRemoveTargetKey(null);
        }}
      />
    </div>
  );
}
