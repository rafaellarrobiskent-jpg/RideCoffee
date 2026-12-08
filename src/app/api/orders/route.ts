import { NextResponse } from "next/server";
import { getApiAuthContext, requireApiBusinessAccess } from "@/lib/auth";
import { createOrderSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const businessId = searchParams.get("business_id")?.trim();
  const statusFilter = searchParams.get("status")?.trim();
  const search = searchParams.get("search")?.trim();

  if (businessId) {
    const ctx = await requireApiBusinessAccess(businessId, undefined, {
      allowClosed: true,
    });
    if (ctx.error || !ctx.supabase) {
      return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    }

    let query = ctx.supabase
      .from("orders")
      .select(
        `
        *,
        customer:profiles!orders_customer_id_fkey(id, full_name, email, phone_number, avatar_url, equipped_border_id),
        promotion:promotions(id, name),
        items:order_items(*, addons:order_item_addons(*))
      `
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false });

    if (statusFilter && statusFilter !== "ALL") {
      query = query.eq("order_status", statusFilter);
    }
    if (search) {
      query = query.ilike("order_number", `%${search}%`);
    }

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ orders: data ?? [] });
  }

  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  let query = ctx.supabase
    .from("orders")
    .select(
      `
      *,
      business:businesses(id, name, slug, logo_url, address),
      items:order_items(*, addons:order_item_addons(*))
    `
    )
    .eq("customer_id", ctx.profile.id)
    .order("created_at", { ascending: false });

  if (statusFilter && statusFilter !== "ALL") {
    query = query.eq("order_status", statusFilter);
  }
  if (search) {
    query = query.ilike("order_number", `%${search}%`);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ orders: data ?? [] });
}

export async function POST(request: Request) {
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid order payload." },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase.rpc("place_customer_order", {
    p_business_id: parsed.data.business_id,
    p_items: parsed.data.items,
    p_promotion_id: parsed.data.promotion_id ?? null,
    p_customer_notes: parsed.data.customer_notes ?? null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ order: data }, { status: 201 });
}
