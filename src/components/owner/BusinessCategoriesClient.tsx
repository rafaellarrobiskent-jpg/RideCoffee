"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Edit2, Loader2, Plus } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  PRODUCT_CATEGORIES,
  STANDARD_CATEGORY_DESCRIPTIONS,
  sortAndFilterStandardCategories,
  type ProductCategoryName,
} from "@/lib/domain";
import type { Category } from "@/lib/types";

export function BusinessCategoriesClient({
  businessId,
  initialCategories,
}: {
  businessId: string;
  initialCategories: Category[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<Category[]>(
    sortAndFilterStandardCategories(initialCategories)
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<ProductCategoryName>(
    PRODUCT_CATEGORIES[0]
  );
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const missingCategories = useMemo(() => {
    const existing = new Set(categories.map((c) => c.name.trim()));
    return PRODUCT_CATEGORIES.filter((name) => !existing.has(name));
  }, [categories]);

  const resetForm = () => {
    setEditingId(null);
    setSelectedName(missingCategories[0] ?? PRODUCT_CATEGORIES[0]);
    setDescription("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId
        ? `/api/businesses/${businessId}/categories/${editingId}`
        : `/api/businesses/${businessId}/categories`;
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: selectedName,
          description:
            description.trim() ||
            STANDARD_CATEGORY_DESCRIPTIONS[selectedName] ||
            null,
          is_active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to save category.", "error");
        return;
      }

      if (editingId) {
        setCategories((prev) =>
          sortAndFilterStandardCategories(
            prev.map((c) => (c.id === editingId ? data.category : c))
          )
        );
        showToast("Category updated!", "success");
      } else {
        setCategories((prev) =>
          sortAndFilterStandardCategories([...prev, data.category])
        );
        showToast("Category enabled!", "success");
      }
      resetForm();
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const showForm = Boolean(editingId) || missingCategories.length > 0;

  return (
    <div className="space-y-8">
      <div className="coffee-card p-6 space-y-2">
        <h2 className="font-display text-lg font-bold text-[#2D211B]">
          Standard RideCoffee Product Categories
        </h2>
        <p className="text-xs text-[#65432F] leading-relaxed">
          All RideCoffee coffee shops use the five general menu categories:{" "}
          <strong>Hot Coffee</strong>, <strong>Iced Coffee</strong>,{" "}
          <strong>Matcha</strong>, <strong>Non-Coffee</strong>, and{" "}
          <strong>Frappe</strong>. Specific drink names belong on individual
          coffee products rather than categories.
        </p>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="coffee-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#2D211B]">
              {editingId
                ? `Edit "${selectedName}" Description`
                : "Enable General Product Category"}
            </h3>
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
                htmlFor="standard-category-name"
                className="block text-xs font-semibold text-[#65432F]"
              >
                Category *
              </label>
              <select
                id="standard-category-name"
                disabled={Boolean(editingId)}
                value={selectedName}
                onChange={(e) =>
                  setSelectedName(e.target.value as ProductCategoryName)
                }
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#A47756] disabled:bg-stone-100"
              >
                {(editingId ? [selectedName] : missingCategories).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="standard-category-desc"
                className="block text-xs font-semibold text-[#65432F]"
              >
                Description
              </label>
              <input
                id="standard-category-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={STANDARD_CATEGORY_DESCRIPTIONS[selectedName]}
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>{editingId ? "Update Category" : "Enable Category"}</span>
            </button>
          </div>
        </form>
      )}

      <div className="coffee-card divide-y divide-[#E4D8CA]">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="p-5 flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-bold text-[#2D211B]">
                  {cat.name}
                </h3>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  Active
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#65432F]">
                {cat.description ||
                  STANDARD_CATEGORY_DESCRIPTIONS[
                    cat.name as ProductCategoryName
                  ] ||
                  "Active storefront category"}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingId(cat.id);
                  setSelectedName(cat.name as ProductCategoryName);
                  setDescription(cat.description ?? "");
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E4D8CA] px-3 py-1.5 text-xs font-semibold text-[#2D211B] hover:bg-[#F4EFE8]"
              >
                <Edit2 className="h-3.5 w-3.5" /> Edit Description
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
