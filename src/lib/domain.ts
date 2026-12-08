import type {
  BusinessMembership,
  CartItem,
  Category,
  DiscountType,
  IceLevel,
  InventoryTransactionType,
  OrderStatus,
  Profile,
  SugarLevel,
} from "./types";

export const PRODUCT_CATEGORIES = [
  "Hot Coffee",
  "Iced Coffee",
  "Matcha",
  "Non-Coffee",
  "Frappe",
] as const;

export type ProductCategoryName = (typeof PRODUCT_CATEGORIES)[number];

export const STANDARD_CATEGORY_DESCRIPTIONS: Record<ProductCategoryName, string> = {
  "Hot Coffee": "Freshly brewed hot espresso and signature coffee drinks.",
  "Iced Coffee": "Chilled espresso, cold brew, and iced coffee favorites.",
  Matcha: "Whisked matcha lattes and green tea espresso pairings.",
  "Non-Coffee": "Chocolate, milk-based, tea, and caffeine-free refreshments.",
  Frappe: "Ice-blended coffee and cream-based frappe beverages.",
};

const PRODUCT_CATEGORY_ORDER = new Map<string, number>(
  PRODUCT_CATEGORIES.map((name, index) => [name, index])
);

export function isStandardProductCategory(
  name?: string | null
): name is ProductCategoryName {
  if (!name) return false;
  return PRODUCT_CATEGORY_ORDER.has(name.trim());
}

export function sortAndFilterStandardCategories<T extends Pick<Category, "name">>(
  categories: T[]
): T[] {
  const byName = new Map<string, T>();
  for (const cat of categories) {
    const trimmed = cat.name.trim();
    if (isStandardProductCategory(trimmed) && !byName.has(trimmed)) {
      byName.set(trimmed, cat);
    }
  }
  return Array.from(byName.values()).sort(
    (a, b) =>
      (PRODUCT_CATEGORY_ORDER.get(a.name.trim()) ?? 99) -
      (PRODUCT_CATEGORY_ORDER.get(b.name.trim()) ?? 99)
  );
}

export const SUGAR_LEVELS: SugarLevel[] = ["0%", "25%", "50%", "75%", "100%"];

export const ICE_LEVELS: IceLevel[] = [
  "Hot",
  "No Ice",
  "Less Ice",
  "Regular Ice",
  "Extra Ice",
];

export const ORDER_STATUSES: OrderStatus[] = [
  "Pending",
  "Accepted",
  "Preparing",
  "Ready for Pickup",
  "Completed",
  "Cancelled",
];

export const BUSINESS_TYPES = [
  "Specialty Coffee Shop",
  "Coffee Stall / Kiosk",
  "Artisanal Roastery",
  "Cafe & Bakery",
  "Drive-Thru Coffee Bar",
];

export const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ["Accepted", "Cancelled"],
  Accepted: ["Preparing", "Cancelled"],
  Preparing: ["Ready for Pickup"],
  "Ready for Pickup": ["Completed"],
  Completed: [],
  Cancelled: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function generateSlug(name: string): string {
  const cleaned = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "coffee-shop";
}

export function canAddCartItemForBusiness(
  currentCart: Pick<CartItem, "business_id">[],
  incomingBusinessId: string
): boolean {
  if (currentCart.length === 0) return true;
  return currentCart.every((item) => item.business_id === incomingBusinessId);
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function calculateCartItemLineTotal(
  item: Pick<CartItem, "unit_price" | "quantity" | "addons">
): number {
  const addonsPerCup = item.addons.reduce(
    (sum, addon) => sum + Number(addon.additional_price) * Number(addon.quantity),
    0
  );
  return Math.round((Number(item.unit_price) + addonsPerCup) * Number(item.quantity) * 100) / 100;
}

export interface PromotionInput {
  discount_type: DiscountType;
  discount_value: number;
  minimum_order_amount: number;
  maximum_discount: number | null;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export function calculatePromotionDiscount(
  subtotal: number,
  promo: PromotionInput | null | undefined,
  now: Date = new Date()
): { discount: number; eligible: boolean; reason?: string } {
  if (!promo) {
    return { discount: 0, eligible: true };
  }

  if (!promo.is_active) {
    return { discount: 0, eligible: false, reason: "Promotion is currently inactive." };
  }

  const start = new Date(promo.start_date);
  const end = new Date(promo.end_date);
  if (now < start || now > end) {
    return { discount: 0, eligible: false, reason: "Promotion is outside its valid date range." };
  }

  if (subtotal < Number(promo.minimum_order_amount)) {
    return {
      discount: 0,
      eligible: false,
      reason: `Minimum order of ${formatCurrency(Number(promo.minimum_order_amount))} required.`,
    };
  }

  let discount = 0;
  if (promo.discount_type === "percentage") {
    discount = Math.round(((subtotal * Number(promo.discount_value)) / 100) * 100) / 100;
    if (promo.maximum_discount !== null && discount > Number(promo.maximum_discount)) {
      discount = Number(promo.maximum_discount);
    }
  } else {
    discount = Number(promo.discount_value);
  }

  if (discount > subtotal) {
    discount = subtotal;
  }

  return {
    discount: Math.round(discount * 100) / 100,
    eligible: true,
  };
}

export function calculateCartSummary(
  items: CartItem[],
  promo: PromotionInput | null | undefined,
  now: Date = new Date()
): {
  subtotal: number;
  discount: number;
  total: number;
  eligible: boolean;
  reason?: string;
} {
  const subtotal =
    Math.round(
      items.reduce((sum, item) => sum + calculateCartItemLineTotal(item), 0) * 100
    ) / 100;

  const promoEval = calculatePromotionDiscount(subtotal, promo, now);
  const total = Math.max(0, Math.round((subtotal - promoEval.discount) * 100) / 100);

  return {
    subtotal,
    discount: promoEval.discount,
    total,
    eligible: promoEval.eligible,
    reason: promoEval.reason,
  };
}

export function calculateNextStock(
  currentStock: number,
  transactionType: InventoryTransactionType,
  quantity: number
): number {
  if (!Number.isFinite(quantity)) {
    throw new Error("Invalid quantity.");
  }

  if (transactionType === "stock_in") {
    if (quantity <= 0) throw new Error("Stock-in quantity must be positive.");
    return Math.round((currentStock + quantity) * 100) / 100;
  }

  if (transactionType === "stock_out") {
    if (quantity <= 0) throw new Error("Stock-out quantity must be positive.");
    const next = Math.round((currentStock - quantity) * 100) / 100;
    if (next < 0) throw new Error("Insufficient stock.");
    return next;
  }

  if (quantity === 0) {
    throw new Error("Adjustment quantity cannot be zero.");
  }
  const adjusted = Math.round((currentStock + quantity) * 100) / 100;
  if (adjusted < 0) {
    throw new Error("Resulting stock cannot be negative.");
  }
  return adjusted;
}

export function buildCartKey(input: {
  business_id: string;
  product_id: string;
  product_size_id: string;
  sugar_level: SugarLevel;
  ice_level: IceLevel;
  addons: Array<{ add_on_id: string; quantity: number }>;
}): string {
  const sortedAddons = [...input.addons]
    .sort((a, b) => a.add_on_id.localeCompare(b.add_on_id))
    .map((a) => `${a.add_on_id}:${a.quantity}`)
    .join(",");
  return `${input.business_id}|${input.product_id}|${input.product_size_id}|${input.sugar_level}|${input.ice_level}|${sortedAddons}`;
}

export function getDefaultLandingRoute(
  profile: Pick<Profile, "account_type"> | null | undefined,
  memberships: Pick<BusinessMembership, "member_role" | "is_active">[] = []
): string {
  if (!profile) return "/login";

  const active = memberships.filter((m) => m.is_active);
  const hasOwned = active.some((m) => m.member_role === "owner");
  if (hasOwned || profile.account_type === "business_owner") {
    return "/owner";
  }
  if (active.length > 0) {
    return "/staff";
  }
  return "/account";
}
