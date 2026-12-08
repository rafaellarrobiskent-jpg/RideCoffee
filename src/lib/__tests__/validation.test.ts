import { describe, expect, it } from "vitest";
import {
  businessSchema,
  closeBusinessSchema,
  createOrderSchema,
  eventSchema,
  inventoryTransactionSchema,
  productSchema,
  promotionSchema,
  requestOwnershipTransferSchema,
  respondOwnershipTransferSchema,
  staffInviteSchema,
  updateProfileSchema,
} from "../validation";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";
const UUID_3 = "33333333-3333-4333-8333-333333333333";

describe("businessSchema", () => {
  it("accepts a valid business onboarding payload", () => {
    const result = businessSchema.safeParse({
      name: "Davao Roast Hub",
      slug: "davao-roast-hub",
      description: "Neighborhood specialty espresso bar.",
      business_type: "Specialty Coffee Shop",
      address: "123 Roxas Ave, Davao City",
      contact_number: "+63 917 555 0100",
      email: "owner@davaoroast.example",
      operating_hours: "7:00 AM - 9:00 PM Daily",
    });
    expect(result.success).toBe(true);
  });

  it("rejects malformed slugs and emails", () => {
    const badSlug = businessSchema.safeParse({
      name: "Test Shop",
      slug: "Bad Slug!",
      business_type: "Coffee Stall / Kiosk",
      address: "123 Street",
      contact_number: "09171234567",
      email: "invalid-email",
      operating_hours: "8am-5pm",
    });
    expect(badSlug.success).toBe(false);
  });
});

describe("staffInviteSchema", () => {
  it("accepts valid email invitation with allowed business roles", () => {
    const result = staffInviteSchema.safeParse({
      invited_email: "barista@example.com",
      invited_role: "barista",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.expires_in_days).toBe(7);
    }
  });

  it("rejects non-staff roles such as owner or admin", () => {
    const ownerResult = staffInviteSchema.safeParse({
      invited_email: "user@example.com",
      invited_role: "owner",
    });
    expect(ownerResult.success).toBe(false);

    const adminResult = staffInviteSchema.safeParse({
      invited_email: "user@example.com",
      invited_role: "admin",
    });
    expect(adminResult.success).toBe(false);
  });
});

describe("createOrderSchema", () => {
  it("requires a valid business_id and at least one item", () => {
    const valid = createOrderSchema.safeParse({
      business_id: UUID_1,
      items: [
        {
          product_id: UUID_2,
          product_size_id: UUID_3,
          quantity: 1,
          sugar_level: "50%",
          ice_level: "Regular Ice",
          addons: [],
        },
      ],
    });
    expect(valid.success).toBe(true);

    const missingBiz = createOrderSchema.safeParse({
      items: [
        {
          product_id: UUID_2,
          product_size_id: UUID_3,
          quantity: 1,
          sugar_level: "50%",
          ice_level: "Regular Ice",
        },
      ],
    });
    expect(missingBiz.success).toBe(false);

    const emptyCart = createOrderSchema.safeParse({
      business_id: UUID_1,
      items: [],
    });
    expect(emptyCart.success).toBe(false);
  });
});

describe("productSchema", () => {
  it("requires positive sizes and enforces recipe ingredients for inventory-tracked products", () => {
    const missingSize = productSchema.safeParse({
      category_id: UUID_1,
      name: "Latte",
      requires_inventory: false,
      sizes: [],
    });
    expect(missingSize.success).toBe(false);

    const trackedMissingRecipe = productSchema.safeParse({
      category_id: UUID_1,
      name: "Spanish Latte",
      requires_inventory: true,
      sizes: [{ size_name: "Medium (16oz)", price: 145, is_available: true }],
      ingredients: [],
    });
    expect(trackedMissingRecipe.success).toBe(false);

    const trackedValid = productSchema.safeParse({
      category_id: UUID_1,
      name: "Spanish Latte",
      requires_inventory: true,
      sizes: [{ size_name: "Medium (16oz)", price: 145, is_available: true }],
      ingredients: [{ ingredient_id: UUID_2, quantity_required: 18 }],
    });
    expect(trackedValid.success).toBe(true);

    const nonTrackedValid = productSchema.safeParse({
      category_id: UUID_1,
      name: "Bottled Water",
      requires_inventory: false,
      sizes: [{ size_name: "500ml", price: 35, is_available: true }],
      ingredients: [],
    });
    expect(nonTrackedValid.success).toBe(true);
  });
});

describe("eventSchema, promotionSchema, inventoryTransactionSchema, business lifecycle & profile schemas", () => {
  it("rejects events or promotions where end_date is not later than start_date", () => {
    const badEvent = eventSchema.safeParse({
      title: "Roast Week",
      start_date: "2026-05-10T10:00:00Z",
      end_date: "2026-05-09T10:00:00Z",
    });
    expect(badEvent.success).toBe(false);

    const badPromoPct = promotionSchema.safeParse({
      name: "Over 100",
      discount_type: "percentage",
      discount_value: 120,
      start_date: "2026-05-01T00:00:00Z",
      end_date: "2026-05-30T00:00:00Z",
    });
    expect(badPromoPct.success).toBe(false);
  });

  it("rejects zero-quantity inventory transactions", () => {
    const zeroTx = inventoryTransactionSchema.safeParse({
      ingredient_id: UUID_1,
      transaction_type: "adjustment",
      quantity: 0,
    });
    expect(zeroTx.success).toBe(false);
  });

  it("validates business ownership transfer and closure confirmation schemas", () => {
    expect(
      requestOwnershipTransferSchema.safeParse({
        to_user_id: UUID_1,
        notes: "Handover to lead manager",
      }).success
    ).toBe(true);
    expect(
      requestOwnershipTransferSchema.safeParse({
        to_user_id: "not-a-uuid",
      }).success
    ).toBe(false);

    expect(respondOwnershipTransferSchema.safeParse({ action: "accept" }).success).toBe(true);
    expect(respondOwnershipTransferSchema.safeParse({ action: "decline" }).success).toBe(true);
    expect(respondOwnershipTransferSchema.safeParse({ action: "cancel" }).success).toBe(true);
    expect(respondOwnershipTransferSchema.safeParse({ action: "force" }).success).toBe(false);

    expect(
      closeBusinessSchema.safeParse({
        confirm_business_name: "Highland Roast",
        acknowledge_permanent: true,
        reason: "Shop retiring",
      }).success
    ).toBe(true);
    expect(
      closeBusinessSchema.safeParse({
        confirm_business_name: "Highland Roast",
        acknowledge_permanent: false,
      }).success
    ).toBe(false);
  });

  it("strips privileged role fields from profile updates", () => {
    const parsed = updateProfileSchema.safeParse({
      full_name: "Maria Santos",
      account_type: "business_owner",
      role_override: "owner",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect("account_type" in parsed.data).toBe(false);
      expect("role_override" in parsed.data).toBe(false);
    }
  });
});
