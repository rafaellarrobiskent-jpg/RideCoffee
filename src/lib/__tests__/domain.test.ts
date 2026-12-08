import { describe, expect, it } from "vitest";
import {
  buildCartKey,
  calculateCartSummary,
  calculateNextStock,
  calculatePromotionDiscount,
  canAddCartItemForBusiness,
  canTransitionOrderStatus,
  generateSlug,
  getDefaultLandingRoute,
} from "../domain";
import type { CartItem } from "../types";

const BIZ_A = "11111111-1111-4111-8111-111111111111";
const BIZ_B = "22222222-2222-4222-8222-222222222222";

describe("canTransitionOrderStatus", () => {
  it("allows valid sequential workflow transitions", () => {
    expect(canTransitionOrderStatus("Pending", "Accepted")).toBe(true);
    expect(canTransitionOrderStatus("Pending", "Cancelled")).toBe(true);
    expect(canTransitionOrderStatus("Accepted", "Preparing")).toBe(true);
    expect(canTransitionOrderStatus("Preparing", "Ready for Pickup")).toBe(true);
    expect(canTransitionOrderStatus("Ready for Pickup", "Completed")).toBe(true);
  });

  it("blocks invalid, skipped, or post-preparation cancellations", () => {
    expect(canTransitionOrderStatus("Pending", "Preparing")).toBe(false);
    expect(canTransitionOrderStatus("Pending", "Completed")).toBe(false);
    expect(canTransitionOrderStatus("Preparing", "Cancelled")).toBe(false);
    expect(canTransitionOrderStatus("Ready for Pickup", "Cancelled")).toBe(false);
    expect(canTransitionOrderStatus("Completed", "Cancelled")).toBe(false);
    expect(canTransitionOrderStatus("Cancelled", "Pending")).toBe(false);
  });
});

describe("generateSlug", () => {
  it("converts business names into clean URL-safe slugs", () => {
    expect(generateSlug("Morning Roast Cafe")).toBe("morning-roast-cafe");
    expect(generateSlug("  Kopi & Co.!!  ")).toBe("kopi-co");
  });

  it("falls back to coffee-shop when input has no alphanumeric characters", () => {
    expect(generateSlug("!!!")).toBe("coffee-shop");
  });
});

describe("multi-business cart isolation and keys", () => {
  it("allows adding items only from the same business or an empty cart", () => {
    expect(canAddCartItemForBusiness([], BIZ_A)).toBe(true);
    expect(canAddCartItemForBusiness([{ business_id: BIZ_A }], BIZ_A)).toBe(true);
    expect(canAddCartItemForBusiness([{ business_id: BIZ_A }], BIZ_B)).toBe(false);
  });

  it("includes business_id and normalizes add-on order in cart keys", () => {
    const key1 = buildCartKey({
      business_id: BIZ_A,
      product_id: "prod-1",
      product_size_id: "size-m",
      sugar_level: "50%",
      ice_level: "Less Ice",
      addons: [
        { add_on_id: "addon-b", quantity: 1 },
        { add_on_id: "addon-a", quantity: 2 },
      ],
    });
    const key2 = buildCartKey({
      business_id: BIZ_A,
      product_id: "prod-1",
      product_size_id: "size-m",
      sugar_level: "50%",
      ice_level: "Less Ice",
      addons: [
        { add_on_id: "addon-a", quantity: 2 },
        { add_on_id: "addon-b", quantity: 1 },
      ],
    });
    const keyOtherBiz = buildCartKey({
      business_id: BIZ_B,
      product_id: "prod-1",
      product_size_id: "size-m",
      sugar_level: "50%",
      ice_level: "Less Ice",
      addons: [
        { add_on_id: "addon-a", quantity: 2 },
        { add_on_id: "addon-b", quantity: 1 },
      ],
    });

    expect(key1).toBe(key2);
    expect(key1).not.toBe(keyOtherBiz);
  });
});

describe("calculatePromotionDiscount and calculateCartSummary", () => {
  const sampleItems: CartItem[] = [
    {
      cart_key: "k1",
      business_id: BIZ_A,
      business_name: "Sample Roast",
      business_slug: "sample-roast",
      product_id: "p1",
      product_name: "Iced Spanish Latte",
      image_url: null,
      product_size_id: "s1",
      size_name: "Medium (16oz)",
      unit_price: 150,
      sugar_level: "50%",
      ice_level: "Less Ice",
      quantity: 2,
      addons: [
        {
          add_on_id: "a1",
          name: "Oat Milk",
          additional_price: 30,
          quantity: 1,
        },
      ],
    },
  ];

  const activeWindow = {
    start_date: "2026-01-01T00:00:00Z",
    end_date: "2026-12-31T23:59:59Z",
    is_active: true,
  };
  const now = new Date("2026-06-15T12:00:00Z");

  it("computes subtotal including per-cup add-ons when no promotion is applied", () => {
    const summary = calculateCartSummary(sampleItems, null, now);
    expect(summary.subtotal).toBe(360);
    expect(summary.discount).toBe(0);
    expect(summary.total).toBe(360);
    expect(summary.eligible).toBe(true);
  });

  it("caps percentage discount at maximum_discount", () => {
    const summary = calculateCartSummary(
      sampleItems,
      {
        ...activeWindow,
        discount_type: "percentage",
        discount_value: 25,
        minimum_order_amount: 200,
        maximum_discount: 50,
      },
      now
    );
    expect(summary.discount).toBe(50);
    expect(summary.total).toBe(310);
    expect(summary.eligible).toBe(true);
  });

  it("caps fixed_amount discounts at subtotal and rejects orders below minimum", () => {
    const capped = calculatePromotionDiscount(
      100,
      {
        ...activeWindow,
        discount_type: "fixed_amount",
        discount_value: 250,
        minimum_order_amount: 0,
        maximum_discount: null,
      },
      now
    );
    expect(capped.discount).toBe(100);

    const ineligible = calculatePromotionDiscount(
      120,
      {
        ...activeWindow,
        discount_type: "fixed_amount",
        discount_value: 20,
        minimum_order_amount: 250,
        maximum_discount: null,
      },
      now
    );
    expect(ineligible.eligible).toBe(false);
    expect(ineligible.discount).toBe(0);
  });
});

describe("calculateNextStock", () => {
  it("handles stock_in, stock_out, and adjustments safely", () => {
    expect(calculateNextStock(100, "stock_in", 25.5)).toBe(125.5);
    expect(calculateNextStock(100, "stock_out", 40)).toBe(60);
    expect(calculateNextStock(100, "adjustment", -15)).toBe(85);
    expect(calculateNextStock(100, "adjustment", 10)).toBe(110);
  });

  it("throws when stock would drop below zero or quantity is invalid", () => {
    expect(() => calculateNextStock(20, "stock_out", 30)).toThrow("Insufficient stock.");
    expect(() => calculateNextStock(10, "adjustment", -15)).toThrow(
      "Resulting stock cannot be negative."
    );
    expect(() => calculateNextStock(10, "adjustment", 0)).toThrow(
      "Adjustment quantity cannot be zero."
    );
  });
});

describe("getDefaultLandingRoute", () => {
  it("routes business owners, active staff, and customers correctly across the three roles", () => {
    expect(getDefaultLandingRoute(null)).toBe("/login");
    expect(
      getDefaultLandingRoute({ account_type: "business_owner" })
    ).toBe("/owner");
    expect(
      getDefaultLandingRoute(
        { account_type: "customer" },
        [{ member_role: "owner", is_active: true }]
      )
    ).toBe("/owner");
    expect(
      getDefaultLandingRoute(
        { account_type: "customer" },
        [{ member_role: "barista", is_active: true }]
      )
    ).toBe("/staff");
    expect(
      getDefaultLandingRoute(
        { account_type: "customer" },
        [{ member_role: "barista", is_active: false }]
      )
    ).toBe("/account");
    expect(
      getDefaultLandingRoute({ account_type: "customer" })
    ).toBe("/account");
  });
});
