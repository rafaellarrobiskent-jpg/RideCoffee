"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  Calendar,
  Check,
  Coffee,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { useCart } from "./CartContext";
import { ConfirmDialog } from "./ConfirmDialog";
import { useToast } from "./ToastProvider";
import {
  ICE_LEVELS,
  SUGAR_LEVELS,
  calculateCartItemLineTotal,
  formatCurrency,
  sortAndFilterStandardCategories,
} from "@/lib/domain";
import type {
  Business,
  CartItem,
  CartItemAddon,
  Category,
  EventRecord,
  EventReward,
  IceLevel,
  Product,
  Promotion,
  SugarLevel,
} from "@/lib/types";

interface StorefrontClientProps {
  business: Business;
  categories: Category[];
  products: Product[];
  events: EventRecord[];
  promotions: Promotion[];
  eventRewards: EventReward[];
}

export function StorefrontClient({
  business,
  categories,
  products,
  events,
  promotions,
  eventRewards,
}: StorefrontClientProps) {
  const { addItem } = useCart();
  const { showToast } = useToast();

  const standardCategories = useMemo(
    () => sortAndFilterStandardCategories(categories),
    [categories]
  );

  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("ALL");
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);

  // Modal Customizer State
  const [selectedSizeId, setSelectedSizeId] = useState("");
  const [sugarLevel, setSugarLevel] = useState<SugarLevel>("100%");
  const [iceLevel, setIceLevel] = useState<IceLevel>("Regular Ice");
  const [addonMap, setAddonMap] = useState<Record<string, number>>({});
  const [quantity, setQuantity] = useState(1);

  // Conflict state if cart currently holds another business's items
  const [pendingConflictItem, setPendingConflictItem] = useState<{
    item: Omit<CartItem, "cart_key">;
    conflictBusinessName: string;
  } | null>(null);

  const openCustomizer = (product: Product) => {
    const availSizes = (product.sizes ?? [])
      .filter((s) => s.is_available)
      .sort((a, b) => Number(a.price) - Number(b.price));

    setActiveProduct(product);
    setSelectedSizeId(availSizes[0]?.id ?? "");
    setSugarLevel("100%");
    setIceLevel("Regular Ice");
    setAddonMap({});
    setQuantity(1);
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId !== "ALL" && p.category_id !== selectedCategoryId) {
        return false;
      }
      if (q) {
        const hay = `${p.name} ${p.description ?? ""} ${
          p.category?.name ?? ""
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedCategoryId, search]);

  const activeSizes = useMemo(
    () =>
      (activeProduct?.sizes ?? [])
        .filter((s) => s.is_available)
        .sort((a, b) => Number(a.price) - Number(b.price)),
    [activeProduct]
  );

  const allowedAddons = useMemo(
    () =>
      (activeProduct?.product_add_ons ?? []).filter(
        (pa) => pa.add_on && pa.add_on.is_available
      ),
    [activeProduct]
  );

  const selectedSize = activeSizes.find((s) => s.id === selectedSizeId);

  const selectedAddons: CartItemAddon[] = useMemo(() => {
    const res: CartItemAddon[] = [];
    for (const pa of allowedAddons) {
      const qty = addonMap[pa.add_on_id] ?? 0;
      if (qty > 0 && pa.add_on) {
        res.push({
          add_on_id: pa.add_on_id,
          name: pa.add_on.name,
          additional_price: Number(pa.additional_price),
          quantity: qty,
        });
      }
    }
    return res;
  }, [allowedAddons, addonMap]);

  const modalTotal = calculateCartItemLineTotal({
    unit_price: Number(selectedSize?.price ?? 0),
    quantity,
    addons: selectedAddons,
  });

  const handleAddToCart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct || !activeProduct.is_available || !selectedSize) {
      showToast("This drink or size is currently unavailable.", "error");
      return;
    }

    const payload: Omit<CartItem, "cart_key"> = {
      business_id: business.id,
      business_name: business.name,
      business_slug: business.slug,
      product_id: activeProduct.id,
      product_name: activeProduct.name,
      image_url: activeProduct.image_url,
      product_size_id: selectedSize.id,
      size_name: selectedSize.size_name,
      unit_price: Number(selectedSize.price),
      sugar_level: sugarLevel,
      ice_level: iceLevel,
      quantity,
      addons: selectedAddons,
    };

    const result = addItem(payload);
    if (!result.ok) {
      setPendingConflictItem({
        item: payload,
        conflictBusinessName: result.conflictBusinessName ?? "another business",
      });
      return;
    }

    showToast(
      `Added ${activeProduct.name} (${selectedSize.size_name}) to cart.`,
      "success"
    );
    setActiveProduct(null);
  };

  return (
    <div className="space-y-10">
      {/* Promotions & Events Banner */}
      {(events.length > 0 || promotions.length > 0 || eventRewards.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {promotions.length > 0 && (
            <div className="coffee-card border-l-4 border-l-[#A47756] p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#A47756]">
                <Tag className="h-4 w-4" />
                Active Shop Promotions
              </div>
              <div className="space-y-2">
                {promotions.map((p) => (
                  <div key={p.id} className="text-xs text-[#2D211B]">
                    <strong>{p.name}</strong> —{" "}
                    {p.discount_type === "percentage"
                      ? `${p.discount_value}% off`
                      : `${formatCurrency(Number(p.discount_value))} off`}{" "}
                    (Min. {formatCurrency(Number(p.minimum_order_amount))})
                  </div>
                ))}
              </div>
            </div>
          )}

          {(events.length > 0 || eventRewards.length > 0) && (
            <div className="coffee-card border-l-4 border-l-[#65432F] p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#65432F]">
                <Calendar className="h-4 w-4" />
                Seasonal Events &amp; Collectible Borders
              </div>
              <div className="space-y-2">
                {events.map((ev) => {
                  const reward = eventRewards.find((r) => r.event_id === ev.id);
                  return (
                    <div key={ev.id} className="text-xs text-[#2D211B]">
                      <p className="font-bold">{ev.title}</p>
                      <p className="text-[#65432F]">
                        {new Date(ev.start_date).toLocaleDateString()} –{" "}
                        {new Date(ev.end_date).toLocaleDateString()}
                      </p>
                      {reward?.profile_border && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[#A47756] font-semibold">
                          <Award className="h-3.5 w-3.5" />
                          Unlock &ldquo;{reward.profile_border.name}&rdquo; after{" "}
                          {reward.required_completed_orders} completed order(s)
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search & Category Tabs */}
      <div className="coffee-card p-4 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#A47756]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search drinks at ${business.name}...`}
            className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#A47756]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategoryId("ALL")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedCategoryId === "ALL"
                ? "bg-[#2D211B] text-white"
                : "bg-[#F4EFE8] text-[#65432F] hover:bg-[#EBE3D7]"
            }`}
          >
            All Menu ({products.length})
          </button>
          {standardCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedCategoryId === cat.id
                  ? "bg-[#2D211B] text-white"
                  : "bg-[#F4EFE8] text-[#65432F] hover:bg-[#EBE3D7]"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="coffee-card p-10 text-center space-y-2">
          <Coffee className="mx-auto h-10 w-10 text-[#A47756]" />
          <h3 className="font-display text-lg font-bold text-[#2D211B]">
            No drinks published yet
          </h3>
          <p className="text-xs text-[#65432F]">
            {products.length === 0
              ? `${business.name} hasn't added coffee products to its menu yet.`
              : "Try adjusting your search keyword or category filter."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => {
            const availSizes = (product.sizes ?? [])
              .filter((s) => s.is_available)
              .sort((a, b) => Number(a.price) - Number(b.price));
            const minPrice = availSizes[0] ? Number(availSizes[0].price) : null;

            return (
              <div
                key={product.id}
                className={`coffee-card flex flex-col overflow-hidden ${
                  product.is_available ? "coffee-card-hover" : "opacity-80 bg-stone-50"
                }`}
              >
                <div className="relative h-48 w-full bg-[#EBE3D7]">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className={`h-full w-full object-cover ${
                        product.is_available ? "" : "grayscale"
                      }`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#A47756]">
                      <Coffee className="h-10 w-10" />
                    </div>
                  )}
                  {!product.is_available && (
                    <span className="absolute top-3 left-3 rounded-full bg-[#2D211B]/90 px-3 py-1 text-xs font-semibold text-white">
                      Unavailable
                    </span>
                  )}
                  {product.event && (
                    <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-[#A47756] px-2.5 py-1 text-[11px] font-semibold text-white">
                      <Sparkles className="h-3 w-3" />
                      {product.event.title}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A47756]">
                    {product.category?.name ?? "Coffee"}
                  </span>
                  <h3 className="mt-1 font-display text-lg font-bold text-[#2D211B]">
                    {product.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#65432F] line-clamp-2 flex-1">
                    {product.description || "Prepared fresh for pickup."}
                  </p>

                  {availSizes.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {availSizes.map((s) => (
                        <span
                          key={s.id}
                          className="rounded-lg bg-[#F4EFE8] px-2 py-0.5 text-[11px] font-medium text-[#65432F]"
                        >
                          {s.size_name}: {formatCurrency(Number(s.price))}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between border-t border-[#E4D8CA] pt-3">
                    <span className="text-base font-bold text-[#2D211B]">
                      {minPrice !== null ? formatCurrency(minPrice) : "N/A"}
                    </span>
                    <button
                      type="button"
                      disabled={!product.is_available || availSizes.length === 0}
                      onClick={() => openCustomizer(product)}
                      className="rounded-xl bg-[#2D211B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#65432F] transition disabled:cursor-not-allowed disabled:bg-stone-300"
                    >
                      {product.is_available ? "Customize & Add" : "Unavailable"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Drink Customization Modal */}
      {activeProduct && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2D211B]/55 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleAddToCart}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E4D8CA] bg-white p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E4D8CA] pb-3">
              <div className="flex items-center gap-3">
                {activeProduct.image_url && (
                  <img
                    src={activeProduct.image_url}
                    alt={activeProduct.name}
                    className="h-14 w-14 rounded-xl object-cover border border-[#E4D8CA] bg-[#EBE3D7] shrink-0"
                  />
                )}
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#A47756]">
                    {business.name}
                    {activeProduct.category?.name
                      ? ` • ${activeProduct.category.name}`
                      : ""}
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#2D211B]">
                    {activeProduct.name}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                className="rounded-lg p-1 text-[#7F6B5D] hover:bg-[#F4EFE8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <p className="text-xs font-bold uppercase text-[#65432F]">Size</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {activeSizes.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSizeId(s.id)}
                    className={`rounded-xl border p-2.5 text-left text-xs transition ${
                      selectedSizeId === s.id
                        ? "border-[#2D211B] bg-[#2D211B] text-white"
                        : "border-[#E4D8CA] bg-white text-[#2D211B]"
                    }`}
                  >
                    <p className="font-bold">{s.size_name}</p>
                    <p className="opacity-85">{formatCurrency(Number(s.price))}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase text-[#65432F]">Sugar Level</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SUGAR_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSugarLevel(lvl)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      sugarLevel === lvl
                        ? "border-[#65432F] bg-[#65432F] text-white"
                        : "border-[#E4D8CA] bg-[#F4EFE8]/60 text-[#2D211B]"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase text-[#65432F]">
                Ice / Temperature
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ICE_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setIceLevel(lvl)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      iceLevel === lvl
                        ? "border-[#65432F] bg-[#65432F] text-white"
                        : "border-[#E4D8CA] bg-[#F4EFE8]/60 text-[#2D211B]"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {allowedAddons.length > 0 && (
              <div>
                <p className="text-xs font-bold uppercase text-[#65432F]">
                  Available Add-Ons
                </p>
                <div className="mt-2 space-y-2">
                  {allowedAddons.map((pa) => {
                    const qty = addonMap[pa.add_on_id] ?? 0;
                    const active = qty > 0;
                    return (
                      <div
                        key={pa.add_on_id}
                        className="flex items-center justify-between rounded-xl border border-[#E4D8CA] p-2.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setAddonMap((prev) => {
                              const next = { ...prev };
                              if (next[pa.add_on_id]) delete next[pa.add_on_id];
                              else next[pa.add_on_id] = 1;
                              return next;
                            })
                          }
                          className="flex items-center gap-2 text-left"
                        >
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded border ${
                              active
                                ? "bg-[#2D211B] border-[#2D211B] text-white"
                                : "border-[#E4D8CA]"
                            }`}
                          >
                            {active && <Check className="h-3 w-3" />}
                          </span>
                          <span className="font-semibold text-[#2D211B]">
                            {pa.add_on?.name} (+
                            {formatCurrency(Number(pa.additional_price))})
                          </span>
                        </button>
                        {active && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setAddonMap((prev) => ({
                                  ...prev,
                                  [pa.add_on_id]: Math.max(0, qty - 1),
                                }))
                              }
                              className="rounded border border-[#E4D8CA] p-1"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-5 text-center font-bold">{qty}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setAddonMap((prev) => ({
                                  ...prev,
                                  [pa.add_on_id]: Math.min(10, qty + 1),
                                }))
                              }
                              className="rounded border border-[#E4D8CA] p-1"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 border-t border-[#E4D8CA] pt-4">
              <div className="inline-flex items-center rounded-xl border border-[#E4D8CA]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2 hover:bg-[#F4EFE8]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center text-sm font-bold">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                  className="p-2 hover:bg-[#F4EFE8]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#2D211B] py-2.5 text-sm font-semibold text-white hover:bg-[#65432F]"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Add to Cart • {formatCurrency(modalTotal)}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Single-Business Cart Enforcement Dialog */}
      <ConfirmDialog
        open={Boolean(pendingConflictItem)}
        title="Start a new cart for this coffee shop?"
        description={`Your cart currently contains drinks from ${
          pendingConflictItem?.conflictBusinessName ?? "another coffee shop"
        }. Each pickup order belongs to one coffee business. Replace your existing cart with this drink?`}
        confirmLabel="Replace Cart"
        destructive={false}
        onCancel={() => setPendingConflictItem(null)}
        onConfirm={() => {
          if (pendingConflictItem) {
            addItem(pendingConflictItem.item, { replaceDifferentBusiness: true });
            showToast(
              `Started new cart for ${business.name} with ${pendingConflictItem.item.product_name}.`,
              "success"
            );
            setActiveProduct(null);
          }
          setPendingConflictItem(null);
        }}
      />
    </div>
  );
}
