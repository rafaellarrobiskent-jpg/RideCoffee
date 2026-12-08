import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { isStandardProductCategory } from "@/lib/domain";
import { productSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string; productId: string }> }
) {
  const { businessId, productId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, undefined, {
    allowClosed: true,
  });
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { data, error } = await ctx.supabase
    .from("products")
    .select(
      "*, category:categories(*), sizes:product_sizes(*), product_add_ons(*, add_on:add_ons(*)), product_ingredients(*, ingredient:ingredients(*))"
    )
    .eq("id", productId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ product: data });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; productId: string }> }
) {
  const { businessId, productId } = await context.params;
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

  const updatePayload: Record<string, string | boolean | null> = {
    category_id: fields.category_id,
    name: fields.name,
    image_url: fields.image_url || null,
    is_available: fields.is_available,
    is_featured: fields.is_featured,
    requires_inventory: fields.requires_inventory,
  };
  if (fields.description !== undefined) {
    updatePayload.description = fields.description || null;
  }
  if (fields.event_id !== undefined) {
    updatePayload.event_id = fields.event_id || null;
  }

  const { data: updated, error: updErr } = await ctx.supabase
    .from("products")
    .update(updatePayload)
    .eq("id", productId)
    .eq("business_id", businessId)
    .select()
    .single();

  if (updErr || !updated) {
    return NextResponse.json(
      { error: updErr?.message ?? "Could not update product." },
      { status: 400 }
    );
  }

  const { data: existingSizes } = await ctx.supabase
    .from("product_sizes")
    .select("id")
    .eq("product_id", productId)
    .eq("business_id", businessId);

  const incomingIds = new Set(sizes.map((s) => s.id).filter(Boolean));
  for (const row of (existingSizes ?? []).filter((s) => !incomingIds.has(s.id))) {
    const { error: delErr } = await ctx.supabase
      .from("product_sizes")
      .delete()
      .eq("id", row.id)
      .eq("business_id", businessId);
    if (delErr) {
      await ctx.supabase
        .from("product_sizes")
        .update({ is_available: false })
        .eq("id", row.id)
        .eq("business_id", businessId);
    }
  }

  for (const sizeInput of sizes) {
    if (sizeInput.id) {
      const { error: e } = await ctx.supabase
        .from("product_sizes")
        .update({
          size_name: sizeInput.size_name,
          price: sizeInput.price,
          is_available: sizeInput.is_available,
        })
        .eq("id", sizeInput.id)
        .eq("product_id", productId)
        .eq("business_id", businessId);
      if (e) return NextResponse.json({ error: e.message }, { status: 400 });
    } else {
      const { error: e } = await ctx.supabase.from("product_sizes").upsert(
        {
          business_id: businessId,
          product_id: productId,
          size_name: sizeInput.size_name,
          price: sizeInput.price,
          is_available: sizeInput.is_available,
        },
        { onConflict: "product_id,size_name" }
      );
      if (e) return NextResponse.json({ error: e.message }, { status: 400 });
    }
  }

  await ctx.supabase
    .from("product_add_ons")
    .delete()
    .eq("product_id", productId)
    .eq("business_id", businessId);
  if (add_ons.length > 0) {
    const { error: e } = await ctx.supabase.from("product_add_ons").insert(
      add_ons.map((a) => ({
        business_id: businessId,
        product_id: productId,
        add_on_id: a.add_on_id,
        additional_price: a.additional_price,
      }))
    );
    if (e) return NextResponse.json({ error: e.message }, { status: 400 });
  }

  await ctx.supabase
    .from("product_ingredients")
    .delete()
    .eq("product_id", productId)
    .eq("business_id", businessId);
  if (ingredients.length > 0) {
    const { error: e } = await ctx.supabase.from("product_ingredients").insert(
      ingredients.map((i) => ({
        business_id: businessId,
        product_id: productId,
        ingredient_id: i.ingredient_id,
        quantity_required: i.quantity_required,
      }))
    );
    if (e) return NextResponse.json({ error: e.message }, { status: 400 });
  }

  return NextResponse.json({ product: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ businessId: string; productId: string }> }
) {
  const { businessId, productId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { error } = await ctx.supabase
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("business_id", businessId);

  if (error) {
    return NextResponse.json(
      {
        error:
          "Cannot delete product with past customer orders. Set it as unavailable instead.",
      },
      { status: 409 }
    );
  }

  return NextResponse.json({ deleted: true });
}
