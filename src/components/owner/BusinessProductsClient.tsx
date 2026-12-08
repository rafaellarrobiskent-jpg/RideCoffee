"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Edit2,
  ImageIcon,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import {
  formatCurrency,
  sortAndFilterStandardCategories,
} from "@/lib/domain";
import type {
  AddOn,
  Category,
  Ingredient,
  Product,
} from "@/lib/types";

interface SizeRow {
  id?: string;
  size_name: string;
  price: string;
  is_available: boolean;
}

interface AddonRow {
  add_on_id: string;
  enabled: boolean;
  additional_price: string;
}

interface RecipeRow {
  ingredient_id: string;
  quantity_required: string;
}

export function BusinessProductsClient({
  businessId,
  initialProducts,
  categories,
  addOns,
  ingredients,
}: {
  businessId: string;
  initialProducts: Product[];
  categories: Category[];
  addOns: AddOn[];
  ingredients: Ingredient[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const standardCategories = useMemo(
    () => sortAndFilterStandardCategories(categories),
    [categories]
  );

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(standardCategories[0]?.id ?? "");
  const [imageUrl, setImageUrl] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [requiresInventory, setRequiresInventory] = useState(ingredients.length > 0);

  const [sizes, setSizes] = useState<SizeRow[]>([
    { size_name: "Small", price: "120", is_available: true },
    { size_name: "Medium", price: "145", is_available: true },
    { size_name: "Large", price: "165", is_available: true },
  ]);

  const [addonRows, setAddonRows] = useState<AddonRow[]>(
    addOns.map((ao) => ({
      add_on_id: ao.id,
      enabled: false,
      additional_price: "30",
    }))
  );

  const [recipes, setRecipes] = useState<RecipeRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setCategoryId(standardCategories[0]?.id ?? "");
    setImageUrl("");
    setUploadError(null);
    setPreviewFailed(false);
    setIsAvailable(true);
    setIsFeatured(false);
    setRequiresInventory(ingredients.length > 0);
    setSizes([
      { size_name: "Small", price: "120", is_available: true },
      { size_name: "Medium", price: "145", is_available: true },
      { size_name: "Large", price: "165", is_available: true },
    ]);
    setAddonRows(
      addOns.map((ao) => ({
        add_on_id: ao.id,
        enabled: false,
        additional_price: "30",
      }))
    );
    setRecipes([]);
  };

  const startEdit = async (prod: Product) => {
    const matchedStandard = standardCategories.find((c) => c.id === prod.category_id);
    setEditingId(prod.id);
    setName(prod.name);
    setCategoryId(matchedStandard?.id ?? standardCategories[0]?.id ?? "");
    setImageUrl(prod.image_url ?? "");
    setUploadError(null);
    setPreviewFailed(false);
    setIsAvailable(prod.is_available);
    setIsFeatured(prod.is_featured);
    setRequiresInventory(prod.requires_inventory ?? true);

    const res = await fetch(`/api/businesses/${businessId}/products/${prod.id}`);
    const detail = await res.json();
    const fullProd: Product = detail.product ?? prod;

    setSizes(
      (fullProd.sizes ?? []).length > 0
        ? (fullProd.sizes ?? []).map((s) => ({
            id: s.id,
            size_name: s.size_name,
            price: String(s.price),
            is_available: s.is_available,
          }))
        : [{ size_name: "Regular", price: "140", is_available: true }]
    );

    const existingAddons = new Map(
      (fullProd.product_add_ons ?? []).map((pa) => [
        pa.add_on_id,
        String(pa.additional_price),
      ])
    );
    setAddonRows(
      addOns.map((ao) => ({
        add_on_id: ao.id,
        enabled: existingAddons.has(ao.id),
        additional_price: existingAddons.get(ao.id) ?? "30",
      }))
    );

    const ingList = (
      fullProd as Product & {
        product_ingredients?: Array<{
          ingredient_id: string;
          quantity_required: number;
        }>;
      }
    ).product_ingredients;

    setRecipes(
      (ingList ?? []).map((pi) => ({
        ingredient_id: pi.ingredient_id,
        quantity_required: String(pi.quantity_required),
      }))
    );
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadError(null);
    setPreviewFailed(false);

    if (file.size > 5 * 1024 * 1024) {
      const msg = "Product image must be 5 MB or smaller.";
      setUploadError(msg);
      showToast(msg, "error");
      return;
    }

    const rawType = file.type.toLowerCase();
    const rawExt = file.name.split(".").pop()?.toLowerCase() ?? "";
    let contentType: "image/png" | "image/jpeg" | "image/webp" | null = null;
    let ext: "png" | "jpg" | "webp" = "png";

    if (rawType === "image/png" || (!rawType && rawExt === "png")) {
      contentType = "image/png";
      ext = "png";
    } else if (
      rawType === "image/jpeg" ||
      rawType === "image/jpg" ||
      (!rawType && (rawExt === "jpg" || rawExt === "jpeg"))
    ) {
      contentType = "image/jpeg";
      ext = "jpg";
    } else if (rawType === "image/webp" || (!rawType && rawExt === "webp")) {
      contentType = "image/webp";
      ext = "webp";
    }

    if (!contentType) {
      const msg = "Unsupported image format. Please choose a PNG, JPG, or WebP file.";
      setUploadError(msg);
      showToast(msg, "error");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const suffix = Math.random().toString(36).slice(2, 8);
      const path = `businesses/${businessId}/products/${Date.now()}-${suffix}.${ext}`;
      const { error } = await supabase.storage
        .from("sonatcoffee-media")
        .upload(path, file, {
          cacheControl: "3600",
          contentType,
          upsert: false,
        });
      if (error) {
        const msg = `Upload failed: ${error.message}. Ensure you are signed in as an owner/manager and supabase/storage.sql is applied, or paste an image URL.`;
        setUploadError(msg);
        showToast(msg, "error");
        return;
      }
      const { data } = supabase.storage.from("sonatcoffee-media").getPublicUrl(path);
      setImageUrl(data.publicUrl);
      showToast("Product photo uploaded!", "success");
    } catch (err) {
      const msg =
        err instanceof Error
          ? `Upload failed: ${err.message}`
          : "Unexpected error while uploading image.";
      setUploadError(msg);
      showToast(msg, "error");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) {
      showToast("Create a category first before adding coffee drinks.", "error");
      return;
    }

    const parsedSizes = sizes
      .filter((s) => s.size_name.trim())
      .map((s) => ({
        id: s.id,
        size_name: s.size_name.trim(),
        price: Number(s.price),
        is_available: s.is_available,
      }));

    if (parsedSizes.length === 0 || parsedSizes.some((s) => !(s.price > 0))) {
      showToast("Provide at least one size with a positive price.", "error");
      return;
    }

    const enabledAddons = addonRows
      .filter((r) => r.enabled)
      .map((r) => ({
        add_on_id: r.add_on_id,
        additional_price: Math.max(0, Number(r.additional_price || 0)),
      }));

    const validRecipes = recipes
      .filter((r) => r.ingredient_id && Number(r.quantity_required) > 0)
      .map((r) => ({
        ingredient_id: r.ingredient_id,
        quantity_required: Number(r.quantity_required),
      }));

    if (requiresInventory && validRecipes.length === 0) {
      showToast(
        "Add at least one recipe ingredient or uncheck 'Requires Recipe Inventory' for non-tracked products.",
        "error"
      );
      return;
    }

    setSaving(true);
    try {
      const url = editingId
        ? `/api/businesses/${businessId}/products/${editingId}`
        : `/api/businesses/${businessId}/products`;
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          category_id: categoryId,
          image_url: imageUrl.trim() || null,
          is_available: isAvailable,
          is_featured: isFeatured,
          requires_inventory: requiresInventory,
          sizes: parsedSizes,
          add_ons: enabledAddons,
          ingredients: validRecipes,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not save product.", "error");
        return;
      }

      const listRes = await fetch(`/api/businesses/${businessId}/products`);
      const listData = await listRes.json();
      if (Array.isArray(listData.products)) {
        setProducts(listData.products);
      }

      showToast(editingId ? "Product updated!" : "Product created!", "success");
      resetForm();
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(
      `/api/businesses/${businessId}/products/${deleteTarget.id}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Cannot delete product.", "error");
    } else {
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      showToast("Product deleted.", "info");
      router.refresh();
    }
    setDeleteTarget(null);
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category?.name ?? "").toLowerCase().includes(q)
    );
  }, [products, search]);

  if (standardCategories.length === 0) {
    return (
      <div className="coffee-card p-8 text-center space-y-3">
        <p className="text-sm text-[#65432F]">
          No active product categories found. Open Categories to initialize Hot
          Coffee, Iced Coffee, Matcha, Non-Coffee, and Frappe before adding
          drinks.
        </p>
        <Link
          href={`/owner/businesses/${businessId}/categories`}
          className="inline-block rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white"
        >
          Go to Categories
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="coffee-card p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            {editingId ? "Edit Coffee Drink" : "Add New Coffee Drink"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-[#65432F] underline"
            >
              Cancel editing
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="product-name"
              className="block text-xs font-semibold text-[#65432F]"
            >
              Product Name *
            </label>
            <input
              id="product-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Spanish Latte"
              className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
            />
          </div>

          <div>
            <label
              htmlFor="product-category"
              className="block text-xs font-semibold text-[#65432F]"
            >
              Category *
            </label>
            <select
              id="product-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
            >
              {standardCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 space-y-2">
            <label
              htmlFor="product-image-url"
              className="block text-xs font-semibold text-[#65432F]"
            >
              Product Image (URL or Upload)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="product-image-url"
                type="url"
                value={imageUrl}
                onChange={(e) => {
                  setImageUrl(e.target.value);
                  setUploadError(null);
                  setPreviewFailed(false);
                }}
                placeholder="https://..."
                className="min-w-[200px] flex-1 rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
              />
              <label
                className={`inline-flex items-center gap-2 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8] px-3.5 py-2 text-xs font-semibold text-[#65432F] hover:bg-[#EBE3D7] ${
                  uploading ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                }`}
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>{uploading ? "Uploading..." : "Upload Image"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploading}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              {imageUrl.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl("");
                    setUploadError(null);
                    setPreviewFailed(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Remove Image</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#7F6B5D]">
              Supported formats: PNG, JPG, WebP (up to 5 MB).
            </p>
            {uploadError && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {uploadError}
              </p>
            )}
            {imageUrl.trim() && (
              <div className="flex items-center gap-3 rounded-xl border border-[#E4D8CA] bg-[#F4EFE8]/50 p-2.5">
                {!previewFailed ? (
                  <img
                    src={imageUrl.trim()}
                    alt="Product preview"
                    onError={() => setPreviewFailed(true)}
                    className="h-16 w-16 rounded-lg object-cover border border-[#E4D8CA] bg-white shrink-0"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-[#E4D8CA] bg-white text-[#A47756] shrink-0">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-[#2D211B]">
                    {previewFailed ? "Preview unavailable for this URL" : "Image Preview"}
                  </p>
                  <p className="truncate text-[11px] text-[#7F6B5D]">{imageUrl.trim()}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-xs font-semibold text-[#2D211B]">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              className="h-4 w-4 accent-[#65432F]"
            />
            Available for Customers
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="h-4 w-4 accent-[#65432F]"
            />
            Featured Drink
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={requiresInventory}
              onChange={(e) => setRequiresInventory(e.target.checked)}
              className="h-4 w-4 accent-[#65432F]"
            />
            Requires Recipe Inventory
          </label>
        </div>

        {/* Sizes Builder */}
        <div className="space-y-2 border-t border-[#E4D8CA] pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#65432F]">
              Sizes &amp; Prices *
            </h3>
            <button
              type="button"
              onClick={() =>
                setSizes((prev) => [
                  ...prev,
                  { size_name: "", price: "145", is_available: true },
                ])
              }
              className="text-xs font-semibold text-[#A47756] hover:text-[#2D211B]"
            >
              + Add Size
            </button>
          </div>
          <div className="space-y-2">
            {sizes.map((s, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Size (e.g. Medium)"
                  value={s.size_name}
                  onChange={(e) =>
                    setSizes((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, size_name: e.target.value } : row
                      )
                    )
                  }
                  className="col-span-5 rounded-xl border border-[#E4D8CA] px-3 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  placeholder="Price"
                  value={s.price}
                  onChange={(e) =>
                    setSizes((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, price: e.target.value } : row
                      )
                    )
                  }
                  className="col-span-4 rounded-xl border border-[#E4D8CA] px-3 py-1.5 text-xs"
                />
                <label className="col-span-2 flex items-center gap-1 text-[11px]">
                  <input
                    type="checkbox"
                    checked={s.is_available}
                    onChange={(e) =>
                      setSizes((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, is_available: e.target.checked } : row
                        )
                      )
                    }
                  />
                  Active
                </label>
                {sizes.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSizes((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-rose-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Add-ons */}
        {addOns.length > 0 && (
          <div className="space-y-2 border-t border-[#E4D8CA] pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#65432F]">
              Allowed Add-Ons
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {addOns.map((ao) => {
                const row = addonRows.find((r) => r.add_on_id === ao.id);
                if (!row) return null;
                return (
                  <div
                    key={ao.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E4D8CA] px-3 py-2 text-xs"
                  >
                    <label className="flex items-center gap-2 font-medium text-[#2D211B]">
                      <input
                        type="checkbox"
                        checked={row.enabled}
                        onChange={(e) =>
                          setAddonRows((prev) =>
                            prev.map((item) =>
                              item.add_on_id === ao.id
                                ? { ...item, enabled: e.target.checked }
                                : item
                            )
                          )
                        }
                      />
                      <span>{ao.name}</span>
                    </label>
                    {row.enabled && (
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.additional_price}
                        onChange={(e) =>
                          setAddonRows((prev) =>
                            prev.map((item) =>
                              item.add_on_id === ao.id
                                ? { ...item, additional_price: e.target.value }
                                : item
                            )
                          )
                        }
                        className="w-20 rounded-lg border border-[#E4D8CA] px-2 py-1 text-right text-xs"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Ingredient Recipe */}
        {ingredients.length > 0 && (
          <div className="space-y-2 border-t border-[#E4D8CA] pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#65432F]">
                Ingredient Recipe (Deducted on Preparing)
              </h3>
              <button
                type="button"
                onClick={() =>
                  setRecipes((prev) => [
                    ...prev,
                    { ingredient_id: ingredients[0]?.id ?? "", quantity_required: "15" },
                  ])
                }
                className="text-xs font-semibold text-[#A47756] hover:text-[#2D211B]"
              >
                + Add Ingredient
              </button>
            </div>
            {recipes.map((rec, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={rec.ingredient_id}
                  onChange={(e) =>
                    setRecipes((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, ingredient_id: e.target.value } : r
                      )
                    )
                  }
                  className="col-span-7 rounded-xl border border-[#E4D8CA] px-3 py-1.5 text-xs"
                >
                  {ingredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.name} ({ing.unit})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={rec.quantity_required}
                  onChange={(e) =>
                    setRecipes((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, quantity_required: e.target.value } : r
                      )
                    )
                  }
                  className="col-span-4 rounded-xl border border-[#E4D8CA] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setRecipes((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="col-span-1 text-rose-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <button
          type="submit"
          disabled={saving || uploading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          <span>{editingId ? "Update Drink" : "Create Drink"}</span>
        </button>
      </form>

      <div className="space-y-4">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A47756]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search shop menu..."
            className="w-full rounded-xl border border-[#E4D8CA] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#A47756]"
          />
        </div>

        <div className="coffee-card divide-y divide-[#E4D8CA]">
          {filteredProducts.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#65432F]">
              No coffee drinks in this shop yet. Add your first drink above!
            </p>
          ) : (
            filteredProducts.map((p) => (
              <div
                key={p.id}
                className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  {p.image_url && (
                    <img
                      src={p.image_url}
                      alt={p.name}
                      className="h-14 w-14 rounded-xl object-cover shrink-0 bg-[#EBE3D7]"
                    />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-[#2D211B]">
                        {p.name}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          p.is_available
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-rose-50 text-rose-800"
                        }`}
                      >
                        {p.is_available ? "Available" : "Unavailable"}
                      </span>
                    </div>
                    <p className="text-xs text-[#65432F]">
                      {p.category?.name ?? "Category"} •{" "}
                      {(p.sizes ?? [])
                        .map(
                          (s) => `${s.size_name}: ${formatCurrency(Number(s.price))}`
                        )
                        .join(" | ")}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E4D8CA] px-3 py-1.5 text-xs font-semibold text-[#2D211B] hover:bg-[#F4EFE8]"
                  >
                    <Edit2 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete product "${deleteTarget?.name ?? ""}"?`}
        description="Products referenced in historical orders cannot be deleted—mark them unavailable instead."
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
