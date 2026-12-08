import fs from "fs";
import path from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  PRODUCT_CATEGORIES,
  isStandardProductCategory,
  sortAndFilterStandardCategories,
} from "../domain";
import { ensureBusinessStandardCategories } from "../categories";
import { categorySchema } from "../validation";

const mockRequireApiBusinessAccess = vi.fn();

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    requireApiBusinessAccess: (...args: unknown[]) =>
      mockRequireApiBusinessAccess(...args),
  };
});

import { POST as createProductPost } from "@/app/api/businesses/[businessId]/products/route";
import { PATCH as updateProductPatch } from "@/app/api/businesses/[businessId]/products/[productId]/route";

const BIZ_ID = "11111111-1111-4111-8111-111111111111";
const PROD_ID = "22222222-2222-4222-8222-222222222222";
const CAT_HOT = "33333333-3333-4333-8333-333333333333";
const CAT_LEGACY = "44444444-4444-4444-8444-444444444444";

describe("RideCoffee general product categories & simplified product form", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("enforces strictly the five general product categories and rejects specific drink names", () => {
    expect([...PRODUCT_CATEGORIES]).toEqual([
      "Hot Coffee",
      "Iced Coffee",
      "Matcha",
      "Non-Coffee",
      "Frappe",
    ]);

    for (const valid of PRODUCT_CATEGORIES) {
      expect(isStandardProductCategory(valid)).toBe(true);
      expect(categorySchema.safeParse({ name: valid }).success).toBe(true);
    }

    for (const invalid of [
      "Macchiato",
      "machiaato",
      "Latte",
      "Americano",
      "Cappuccino",
      "Espresso",
    ]) {
      expect(isStandardProductCategory(invalid)).toBe(false);
      expect(categorySchema.safeParse({ name: invalid }).success).toBe(false);
    }
  });

  it("filters out legacy drink-specific categories and preserves canonical ordering", () => {
    const filtered = sortAndFilterStandardCategories([
      { id: "c1", name: "Frappe" },
      { id: "c2", name: "machiaato" },
      { id: "c3", name: "Matcha" },
      { id: "c4", name: "Hot Coffee" },
      { id: "c5", name: "Latte" },
      { id: "c6", name: "Non-Coffee" },
      { id: "c7", name: "Iced Coffee" },
    ]);

    expect(filtered.map((c) => c.name)).toEqual([
      "Hot Coffee",
      "Iced Coffee",
      "Matcha",
      "Non-Coffee",
      "Frappe",
    ]);
  });

  it("provisions missing general categories and deactivates unused legacy categories cleanly", async () => {
    const legacyRow = {
      id: CAT_LEGACY,
      business_id: BIZ_ID,
      name: "machiaato",
      description: null,
      is_active: true,
      created_at: "2026-12-08T00:00:00Z",
    };

    const fullStandardRows = PRODUCT_CATEGORIES.map((name, idx) => ({
      id: `00000000-0000-4000-8000-00000000000${idx + 1}`,
      business_id: BIZ_ID,
      name,
      description: `${name} drinks`,
      is_active: true,
      created_at: "2026-12-08T00:00:00Z",
    }));

    const insertCategories = vi.fn().mockResolvedValue({ error: null });
    const updateDeactivateIn = vi.fn().mockResolvedValue({ error: null });
    const updateDeactivateEq = vi.fn(() => ({ in: updateDeactivateIn }));
    const updateCategories = vi.fn(() => ({ eq: updateDeactivateEq }));

    let catSelectCall = 0;
    const supabase = {
      from: vi.fn((table: string) => {
        if (table === "categories") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn().mockImplementation(() => {
                catSelectCall += 1;
                return Promise.resolve({
                  data: catSelectCall === 1 ? [legacyRow] : [legacyRow, ...fullStandardRows],
                  error: null,
                });
              }),
            })),
            insert: insertCategories,
            update: updateCategories,
          };
        }
        if (table === "products") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                in: vi.fn().mockResolvedValue({ data: [], error: null }),
              })),
            })),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    };

    const result = await ensureBusinessStandardCategories(
      supabase as unknown as Parameters<typeof ensureBusinessStandardCategories>[0],
      BIZ_ID
    );

    expect(insertCategories).toHaveBeenCalledTimes(1);
    const insertedPayload = insertCategories.mock.calls[0][0] as Array<{ name: string }>;
    expect(insertedPayload.map((r) => r.name)).toEqual([...PRODUCT_CATEGORIES]);
    expect(updateCategories).toHaveBeenCalledWith({ is_active: false });
    expect(updateDeactivateIn).toHaveBeenCalledWith("id", [CAT_LEGACY]);
    expect(result.map((c) => c.name)).toEqual([...PRODUCT_CATEGORIES]);
  });

  it("blocks saving products under drink-specific categories and preserves omitted legacy fields on simplified PATCH", async () => {
    const legacyCategorySingle = vi.fn().mockResolvedValue({
      data: { id: CAT_LEGACY, name: "machiaato", is_active: true },
    });
    const makeCatLookupSupabase = (catLookupFn: ReturnType<typeof vi.fn>) => ({
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: catLookupFn,
            })),
          })),
        })),
      })),
    });

    mockRequireApiBusinessAccess.mockResolvedValueOnce({
      error: null,
      status: 200,
      supabase: makeCatLookupSupabase(legacyCategorySingle),
    });

    const badCreateRes = await createProductPost(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/products`, {
        method: "POST",
        body: JSON.stringify({
          category_id: CAT_LEGACY,
          name: "Caramel Macchiato",
          requires_inventory: false,
          sizes: [{ size_name: "Medium", price: 145, is_available: true }],
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(badCreateRes.status).toBe(400);

    const productUpdateMock = vi.fn(() => ({
      eq: vi.fn(() => ({
        eq: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: { id: PROD_ID, name: "Matcha Oat Latte", category_id: CAT_HOT },
              error: null,
            }),
          })),
        })),
      })),
    }));

    const patchSupabase = {
      from: vi.fn((table: string) => {
        if (table === "categories") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { id: CAT_HOT, name: "Matcha", is_active: true },
                  }),
                })),
              })),
            })),
          };
        }
        if (table === "products") {
          return { update: productUpdateMock };
        }
        if (table === "product_sizes") {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn().mockResolvedValue({ data: [] }),
              })),
            })),
            upsert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        return {
          delete: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
            })),
          })),
        };
      }),
    };

    mockRequireApiBusinessAccess.mockResolvedValueOnce({
      error: null,
      status: 200,
      supabase: patchSupabase,
    });

    const patchRes = await updateProductPatch(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/products/${PROD_ID}`, {
        method: "PATCH",
        body: JSON.stringify({
          category_id: CAT_HOT,
          name: "Matcha Oat Latte",
          image_url: "https://example.com/matcha.png",
          is_available: true,
          is_featured: true,
          requires_inventory: false,
          sizes: [{ size_name: "Medium", price: 165, is_available: true }],
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID, productId: PROD_ID }) }
    );

    expect(patchRes.status).toBe(200);
    expect(productUpdateMock).toHaveBeenCalledWith(
      expect.not.objectContaining({
        description: expect.anything(),
        event_id: expect.anything(),
      })
    );
  });

  it("removes Description and Event Tie-In from BusinessProductsClient while preserving checkboxes, upload UI, and storefront Events/Promos", () => {
    const rootDir = process.cwd();
    const productsClient = fs.readFileSync(
      path.join(rootDir, "src", "components", "owner", "BusinessProductsClient.tsx"),
      "utf8"
    );
    const categoriesClient = fs.readFileSync(
      path.join(rootDir, "src", "components", "owner", "BusinessCategoriesClient.tsx"),
      "utf8"
    );
    const storefrontClient = fs.readFileSync(
      path.join(rootDir, "src", "components", "StorefrontClient.tsx"),
      "utf8"
    );
    const ownerShell = fs.readFileSync(
      path.join(rootDir, "src", "components", "owner", "OwnerShell.tsx"),
      "utf8"
    );

    // Simplified Add/Edit form checks
    expect(productsClient).not.toContain("Event Tie-In");
    expect(productsClient).not.toContain("Regular Menu Drink");
    expect(productsClient).not.toContain("<textarea");
    expect(productsClient).toContain("Product Name *");
    expect(productsClient).toContain("Category *");
    expect(productsClient).toContain("Available for Customers");
    expect(productsClient).toContain("Featured Drink");
    expect(productsClient).toContain("Requires Recipe Inventory");
    expect(productsClient).toContain("Upload Image");
    expect(productsClient).toContain("Image Preview");
    expect(productsClient).toContain("Remove Image");
    expect(productsClient).toContain("disabled={saving || uploading}");

    // Categories management checks
    expect(categoriesClient).not.toContain("Signature Espresso");
    expect(categoriesClient).not.toContain("Cold Brew");

    // Storefront and platform Events/Promotions preserved
    expect(storefrontClient).toContain("Active Shop Promotions");
    expect(storefrontClient).toContain("Seasonal Events");
    expect(ownerShell).toContain("Events, Promos & Borders");
  });
});
