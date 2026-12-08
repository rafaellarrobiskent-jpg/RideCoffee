import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { businessSchema } from "@/lib/validation";

export async function GET(request: Request) {
  if (!hasSupabaseEnv()) {
    return NextResponse.json({ businesses: [], configured: false });
  }

  const { searchParams } = new URL(request.url);
  const mine = searchParams.get("mine") === "true";
  const managed = searchParams.get("managed") === "true";
  const search = searchParams.get("search")?.trim() ?? "";
  const typeFilter = searchParams.get("type")?.trim() ?? "";

  if (managed) {
    const ctx = await getApiAuthContext();
    if (ctx.error || !ctx.supabase || !ctx.profile) {
      return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    }
    const [{ data: ownedData, error: ownedErr }, { data: membershipData, error: memErr }] =
      await Promise.all([
        ctx.supabase
          .from("businesses")
          .select("*")
          .eq("owner_id", ctx.profile.id)
          .neq("business_status", "closed")
          .order("created_at", { ascending: false }),
        ctx.supabase
          .from("business_memberships")
          .select("member_role, business:businesses(*)")
          .eq("user_id", ctx.profile.id)
          .eq("is_active", true)
          .in("member_role", ["owner", "manager"]),
      ]);

    if (ownedErr || memErr) {
      return NextResponse.json(
        { error: ownedErr?.message ?? memErr?.message ?? "Failed to load workspaces." },
        { status: 500 }
      );
    }

    const byId = new Map<string, Record<string, unknown>>();
    for (const biz of ownedData ?? []) {
      byId.set(biz.id, biz);
    }
    for (const row of membershipData ?? []) {
      const biz = Array.isArray(row.business) ? row.business[0] : row.business;
      if (biz && biz.business_status !== "closed" && !byId.has(biz.id)) {
        byId.set(biz.id, biz);
      }
    }

    return NextResponse.json({ businesses: Array.from(byId.values()) });
  }

  if (mine) {
    const ctx = await getApiAuthContext();
    if (ctx.error || !ctx.supabase || !ctx.profile) {
      return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    }
    const { data, error } = await ctx.supabase
      .from("businesses")
      .select("*")
      .eq("owner_id", ctx.profile.id)
      .order("created_at", { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ businesses: data ?? [] });
  }

  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("businesses")
    .select("*")
    .eq("business_status", "approved")
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (typeFilter && typeFilter !== "ALL") {
    query = query.eq("business_type", typeFilter);
  }
  if (search) {
    query = query.or(
      `name.ilike.%${search}%,description.ilike.%${search}%,address.ilike.%${search}%`
    );
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ businesses: data ?? [] });
}

export async function POST(request: Request) {
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = businessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid business details." },
      { status: 400 }
    );
  }

  // Check slug uniqueness explicitly for clear feedback
  const { data: existingSlug } = await ctx.supabase
    .from("businesses")
    .select("id")
    .eq("slug", parsed.data.slug)
    .maybeSingle();

  if (existingSlug) {
    return NextResponse.json(
      {
        error:
          "That business slug URL is already taken. Choose a slightly different slug.",
      },
      { status: 409 }
    );
  }

  const { data: business, error } = await ctx.supabase
    .from("businesses")
    .insert({
      owner_id: ctx.profile.id,
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.description ?? null,
      business_type: parsed.data.business_type,
      logo_url: parsed.data.logo_url || null,
      address: parsed.data.address,
      contact_number: parsed.data.contact_number,
      email: parsed.data.email,
      operating_hours: parsed.data.operating_hours,
      business_status: "approved",
      is_active: true,
    })
    .select()
    .single();

  if (error || !business) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create business." },
      { status: 400 }
    );
  }

  return NextResponse.json({ business }, { status: 201 });
}
