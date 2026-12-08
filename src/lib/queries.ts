import { sortAndFilterStandardCategories } from "./domain";
import { hasSupabaseEnv } from "./supabase/config";
import { createServerSupabaseClient } from "./supabase/server";
import type {
  Business,
  BusinessMembership,
  BusinessOwnershipTransfer,
  BusinessSalesSummary,
  Category,
  EventRecord,
  EventReward,
  Ingredient,
  Order,
  Product,
  Promotion,
} from "./types";

export async function getHomeDirectoryPreview(): Promise<{
  configured: boolean;
  businesses: Business[];
  activeEvents: Array<EventRecord & { business?: Pick<Business, "id" | "name" | "slug"> | null }>;
}> {
  if (!hasSupabaseEnv()) {
    return { configured: false, businesses: [], activeEvents: [] };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const nowIso = new Date().toISOString();

    const [bizRes, eventsRes] = await Promise.all([
      supabase
        .from("businesses")
        .select("*")
        .eq("business_status", "approved")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("events")
        .select("*, business:businesses!inner(id, name, slug, business_status, is_active)")
        .eq("event_status", "published")
        .eq("business.business_status", "approved")
        .eq("business.is_active", true)
        .gte("end_date", nowIso)
        .order("start_date", { ascending: true })
        .limit(4),
    ]);

    return {
      configured: true,
      businesses: (bizRes.data ?? []) as Business[],
      activeEvents: (eventsRes.data ?? []) as Array<
        EventRecord & { business?: Pick<Business, "id" | "name" | "slug"> | null }
      >,
    };
  } catch {
    return { configured: true, businesses: [], activeEvents: [] };
  }
}

export async function getBusinessStorefrontData(slug: string): Promise<{
  configured: boolean;
  business: Business | null;
  categories: Category[];
  products: Product[];
  events: EventRecord[];
  promotions: Promotion[];
  eventRewards: EventReward[];
}> {
  if (!hasSupabaseEnv()) {
    return {
      configured: false,
      business: null,
      categories: [],
      products: [],
      events: [],
      promotions: [],
      eventRewards: [],
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data: business } = await supabase
    .from("businesses")
    .select("*")
    .eq("slug", slug)
    .eq("business_status", "approved")
    .eq("is_active", true)
    .maybeSingle();

  if (!business) {
    return {
      configured: true,
      business: null,
      categories: [],
      products: [],
      events: [],
      promotions: [],
      eventRewards: [],
    };
  }

  const nowIso = new Date().toISOString();
  const [catRes, prodRes, eventsRes, promoRes, rewardsRes] = await Promise.all([
    supabase
      .from("categories")
      .select("*")
      .eq("business_id", business.id)
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("products")
      .select(
        `
        *,
        category:categories(*),
        event:events(id, title, event_status, start_date, end_date),
        sizes:product_sizes(*),
        product_add_ons(*, add_on:add_ons(*))
      `
      )
      .eq("business_id", business.id)
      .order("is_available", { ascending: false })
      .order("name", { ascending: true }),
    supabase
      .from("events")
      .select("*")
      .eq("business_id", business.id)
      .eq("event_status", "published")
      .gte("end_date", nowIso)
      .order("start_date", { ascending: true }),
    supabase
      .from("promotions")
      .select("*, event:events(id, title, event_status, start_date, end_date)")
      .eq("business_id", business.id)
      .eq("is_active", true)
      .lte("start_date", nowIso)
      .gte("end_date", nowIso)
      .order("end_date", { ascending: true }),
    supabase
      .from("event_rewards")
      .select("*, event:events(*), profile_border:profile_borders(*)")
      .eq("business_id", business.id),
  ]);

  const activePromos = ((promoRes.data ?? []) as Promotion[]).filter((p) => {
    if (!p.event) return true;
    return p.event.event_status === "published" && new Date(p.event.end_date) >= new Date();
  });

  return {
    configured: true,
    business: business as Business,
    categories: sortAndFilterStandardCategories((catRes.data ?? []) as Category[]),
    products: (prodRes.data ?? []) as Product[],
    events: (eventsRes.data ?? []) as EventRecord[],
    promotions: activePromos,
    eventRewards: (rewardsRes.data ?? []) as EventReward[],
  };
}

export async function getBusinessDashboardData(businessId: string) {
  const supabase = await createServerSupabaseClient();
  const nowMs = Date.now();
  const windowStartIso = new Date(
    nowMs - 13 * 24 * 60 * 60 * 1000
  ).toISOString();

  const [
    summaryRes,
    bestSellersRes,
    recentOrdersRes,
    ingredientsRes,
    salesHistoryRes,
  ] = await Promise.all([
    supabase
      .from("business_sales_summary")
      .select("*")
      .eq("business_id", businessId)
      .maybeSingle(),
    supabase
      .from("business_best_selling_products")
      .select("*")
      .eq("business_id", businessId)
      .order("units_sold", { ascending: false })
      .limit(6),
    supabase
      .from("orders")
      .select(
        "id, order_number, order_status, total_amount, created_at, customer:profiles!orders_customer_id_fkey(full_name)"
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("ingredients")
      .select("*")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .order("current_stock", { ascending: true }),
    supabase
      .from("orders")
      .select("total_amount, created_at")
      .eq("business_id", businessId)
      .eq("order_status", "Completed")
      .gte("created_at", windowStartIso),
  ]);

  const summary: BusinessSalesSummary = (summaryRes.data as BusinessSalesSummary) ?? {
    business_id: businessId,
    business_name: "",
    business_slug: "",
    total_orders: 0,
    todays_orders: 0,
    total_sales: 0,
    todays_sales: 0,
    active_pipeline_order_value: 0,
    todays_pipeline_order_value: 0,
    pending_orders: 0,
    accepted_orders: 0,
    preparing_orders: 0,
    ready_orders: 0,
    completed_orders: 0,
    cancelled_orders: 0,
    low_stock_ingredients: 0,
  };

  const bestSellers = (bestSellersRes.data ?? []) as Array<{
    product_id: string;
    product_name: string;
    units_sold: number;
    product_revenue: number;
  }>;

  const recentOrders = (recentOrdersRes.data ?? []) as unknown as Order[];
  const allIngredients = (ingredientsRes.data ?? []) as Ingredient[];
  const lowStock = allIngredients.filter(
    (i) => Number(i.current_stock) <= Number(i.reorder_level)
  );

  const dailyMap = new Map<string, { label: string; sales: number }>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(nowMs - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, {
      label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      sales: 0,
    });
  }
  for (const row of salesHistoryRes.data ?? []) {
    const key = new Date(row.created_at).toISOString().slice(0, 10);
    const entry = dailyMap.get(key);
    if (entry) {
      entry.sales += Number(row.total_amount);
    }
  }

  return {
    summary,
    bestSellers,
    recentOrders,
    lowStock,
    ingredientCount: allIngredients.length,
    dailySeries: Array.from(dailyMap.values()),
  };
}

export async function getIncomingPendingOwnershipTransfers(
  userId: string
): Promise<BusinessOwnershipTransfer[]> {
  if (!hasSupabaseEnv()) return [];

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("business_ownership_transfers")
      .select(
        `
        *,
        business:businesses(id, name, slug, business_type, logo_url, business_status),
        from_owner:profiles!business_ownership_transfers_from_owner_id_fkey(id, full_name, email, avatar_url)
      `
      )
      .eq("to_user_id", userId)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .order("requested_at", { ascending: false });

    if (error || !data) return [];
    return data as unknown as BusinessOwnershipTransfer[];
  } catch {
    return [];
  }
}

export async function getBusinessManagementData(businessId: string) {
  const supabase = await createServerSupabaseClient();
  const [membersRes, transfersRes, openOrdersRes] = await Promise.all([
    supabase
      .from("business_memberships")
      .select(
        "*, user:profiles!business_memberships_user_id_fkey(id, full_name, email, phone_number, avatar_url)"
      )
      .eq("business_id", businessId)
      .eq("is_active", true)
      .in("member_role", ["manager", "barista", "staff"])
      .order("joined_at", { ascending: true }),
    supabase
      .from("business_ownership_transfers")
      .select(
        `
        *,
        from_owner:profiles!business_ownership_transfers_from_owner_id_fkey(id, full_name, email, avatar_url),
        to_user:profiles!business_ownership_transfers_to_user_id_fkey(id, full_name, email, avatar_url)
      `
      )
      .eq("business_id", businessId)
      .order("requested_at", { ascending: false })
      .limit(20),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .in("order_status", ["Pending", "Accepted", "Preparing", "Ready for Pickup"]),
  ]);

  const now = Date.now();
  const transfers = ((transfersRes.data ?? []) as unknown as BusinessOwnershipTransfer[]).map(
    (t) =>
      t.status === "pending" && new Date(t.expires_at).getTime() < now
        ? { ...t, status: "expired" as const }
        : t
  );

  return {
    eligibleMembers: (membersRes.data ?? []) as unknown as BusinessMembership[],
    transfers,
    activeTransfer: transfers.find((t) => t.status === "pending") ?? null,
    openOrdersCount: openOrdersRes.count ?? 0,
  };
}
