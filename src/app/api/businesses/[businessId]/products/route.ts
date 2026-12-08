import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { isStandardProductCategory } from "@/lib/domain";
import { productSchema } from "@/lib/validation";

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

  const { data, error } = await ctx.supabase
    .from("products")
    .select(
      "*, category:categories(*), event:events(id, title), sizes:product_sizes(*), product_add_ons(*)"
    )
    .eq("business_id", businessId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ products: data ?? [] });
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
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid product data." },
      { status: 400 }
    );
  }

  const { sizes, add_ons, ingredients, ...fields } = parsed.data;

  const { data: category } = await ctx.supabase
    .from("categories")
    .select("id, name, is_active")
    .eq("id", fields.category_id)
    .eq("business_id", businessId)
    .maybeSingle();

  if (!category || !isStandardProductCategory(category.name) || !category.is_active) {
    return NextResponse.json(
      {
        error:
          "Please select an active general category: Hot Coffee, Iced Coffee, Matcha, Non-Coffee, or Frappe.",
      },
      { status: 400 }
    );
  }

  const { data: product, error: prodError } = await ctx.supabase
    .from("products")
    .insert({
      business_id: businessId,
      category_id: fields.category_id,
      event_id: fields.event_id || null,
      name: fields.name,
      description: fields.description || null,
      image_url: fields.image_url || null,
      is_available: fields.is_available,
      is_featured: fields.is_featured,
      requires_inventory: fields.requires_inventory,
    })
    .select()
    .single();

  if (prodError || !product) {
    return NextResponse.json(
      { error: prodError?.message ?? "Failed to create product." },
      { status: 400 }
    );
  }

  const { error: sizesErr } = await ctx.supabase.from("product_sizes").insert(
    sizes.map((s) => ({
      business_id: businessId,
      product_id: product.id,
      size_name: s.size_name,
      price: s.price,
      is_available: s.is_available,
    }))
  );

  if (sizesErr) {
    await ctx.supabase.from("products").delete().eq("id", product.id);
    return NextResponse.json({ error: sizesErr.message }, { status: 400 });
  }

  if (add_ons.length > 0) {
    const { error: aoErr } = await ctx.supabase.from("product_add_ons").insert(
      add_ons.map((a) => ({
        business_id: businessId,
        product_id: product.id,
        add_on_id: a.add_on_id,
        additional_price: a.additional_price,
      }))
    );
    if (aoErr) {
      return NextResponse.json({ error: aoErr.message }, { status: 400 });
    }
  }

  if (ingredients.length > 0) {
    const { error: ingErr } = await ctx.supabase
      .from("product_ingredients")
      .insert(
        ingredients.map((i) => ({
          business_id: businessId,
          product_id: product.id,
          ingredient_id: i.ingredient_id,
          quantity_required: i.quantity_required,
        }))
      );
    if (ingErr) {
      return NextResponse.json({ error: ingErr.message }, { status: 400 });
    }
  }

  return NextResponse.json({ product }, { status: 201 });
}
