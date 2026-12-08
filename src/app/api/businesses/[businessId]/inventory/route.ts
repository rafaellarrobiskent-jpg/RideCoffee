import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { ingredientSchema, inventoryTransactionSchema } from "@/lib/validation";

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

  const [{ data: ingredients, error: ingErr }, { data: transactions, error: txErr }] =
    await Promise.all([
      ctx.supabase
        .from("ingredients")
        .select("*")
        .eq("business_id", businessId)
        .order("name", { ascending: true }),
      ctx.supabase
        .from("inventory_transactions")
        .select(
          "*, ingredient:ingredients(id, name, unit), performer:profiles!inventory_transactions_performed_by_fkey(id, full_name)"
        )
        .eq("business_id", businessId)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

  if (ingErr || txErr) {
    return NextResponse.json(
      { error: ingErr?.message ?? txErr?.message ?? "Failed to load inventory." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ingredients: ingredients ?? [],
    transactions: transactions ?? [],
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  if (body.action === "transaction") {
    const parsed = inventoryTransactionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid stock transaction." },
        { status: 400 }
      );
    }

    const { data, error } = await ctx.supabase.rpc(
      "record_inventory_transaction",
      {
        p_business_id: businessId,
        p_ingredient_id: parsed.data.ingredient_id,
        p_transaction_type: parsed.data.transaction_type,
        p_quantity: parsed.data.quantity,
        p_reason: parsed.data.reason ?? null,
      }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ transaction: data }, { status: 201 });
  }

  const parsed = ingredientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid ingredient payload." },
      { status: 400 }
    );
  }

  const { data: ingredient, error } = await ctx.supabase
    .from("ingredients")
    .insert({
      business_id: businessId,
      ...parsed.data,
    })
    .select()
    .single();

  if (error || !ingredient) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create ingredient." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ingredient }, { status: 201 });
}
