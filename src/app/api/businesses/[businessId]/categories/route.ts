import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { ensureBusinessStandardCategories } from "@/lib/categories";
import { sortAndFilterStandardCategories } from "@/lib/domain";
import { categorySchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, undefined, {
    allowClosed: true,
  });
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  if (
    ctx.business?.business_status !== "closed" &&
    ctx.memberRole &&
    ["owner", "manager"].includes(ctx.memberRole)
  ) {
    const categories = await ensureBusinessStandardCategories(
      ctx.supabase,
      businessId,
      { isClosed: false }
    );
    return NextResponse.json({ categories });
  }

  const { data, error } = await ctx.supabase
    .from("categories")
    .select("*")
    .eq("business_id", businessId)
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({
    categories: sortAndFilterStandardCategories(data ?? []),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = categorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid category data." },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("categories")
    .insert({
      business_id: businessId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      is_active: parsed.data.is_active,
    })
    .select()
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ category: data }, { status: 201 });
}
