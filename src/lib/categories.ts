import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PRODUCT_CATEGORIES,
  STANDARD_CATEGORY_DESCRIPTIONS,
  isStandardProductCategory,
  sortAndFilterStandardCategories,
} from "./domain";
import type { Category } from "./types";

/**
 * Ensures every open business has the five standard RideCoffee product categories
 * in `public.categories` using the caller's RLS-authenticated Supabase client
 * (without altering schema or executing raw SQL).
 *
 * Also safely deactivates unused non-standard legacy categories (such as old
 * drink-specific categories with zero assigned products) so they do not appear
 * on customer storefronts.
 */
export async function ensureBusinessStandardCategories(
  supabase: SupabaseClient,
  businessId: string,
  options: { isClosed?: boolean } = {}
): Promise<Category[]> {
  const { data: existingRows, error: fetchError } = await supabase
    .from("categories")
    .select("*")
    .eq("business_id", businessId);

  if (fetchError || !Array.isArray(existingRows)) {
    return [];
  }

  let currentRows = existingRows as Category[];

  if (!options.isClosed) {
    const existingByName = new Map(
      currentRows.map((c) => [c.name.trim().toLowerCase(), c])
    );

    const missing = PRODUCT_CATEGORIES.filter(
      (name) => !existingByName.has(name.toLowerCase())
    );

    let mutated = false;

    if (missing.length > 0) {
      const { error: insertErr } = await supabase.from("categories").insert(
        missing.map((name) => ({
          business_id: businessId,
          name,
          description: STANDARD_CATEGORY_DESCRIPTIONS[name],
          is_active: true,
        }))
      );

      // Ignore 23505 race conflict and re-fetch below
      if (!insertErr || insertErr.code === "23505") {
        mutated = true;
      }
    }

    const inactiveStandardIds = currentRows
      .filter((c) => isStandardProductCategory(c.name) && !c.is_active)
      .map((c) => c.id);

    if (inactiveStandardIds.length > 0) {
      const { error: reactivateErr } = await supabase
        .from("categories")
        .update({ is_active: true })
        .eq("business_id", businessId)
        .in("id", inactiveStandardIds);

      if (!reactivateErr) {
        mutated = true;
      }
    }

    const activeLegacyIds = currentRows
      .filter((c) => !isStandardProductCategory(c.name) && c.is_active)
      .map((c) => c.id);

    if (activeLegacyIds.length > 0) {
      const { data: linkedProducts } = await supabase
        .from("products")
        .select("category_id")
        .eq("business_id", businessId)
        .in("category_id", activeLegacyIds);

      const usedIds = new Set(
        (linkedProducts ?? []).map((p: { category_id: string }) => p.category_id)
      );
      const unusedLegacyIds = activeLegacyIds.filter((id) => !usedIds.has(id));

      if (unusedLegacyIds.length > 0) {
        const { error: deactivateErr } = await supabase
          .from("categories")
          .update({ is_active: false })
          .eq("business_id", businessId)
          .in("id", unusedLegacyIds);

        if (!deactivateErr) {
          mutated = true;
        }
      }
    }

    if (mutated) {
      const { data: refreshed } = await supabase
        .from("categories")
        .select("*")
        .eq("business_id", businessId);
      if (Array.isArray(refreshed)) {
        currentRows = refreshed as Category[];
      }
    }
  }

  return sortAndFilterStandardCategories(currentRows);
}
