import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { promotionSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; promotionId: string }> }
) {
  const { businessId, promotionId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = promotionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid promotion payload." },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("promotions")
    .update({
      event_id: parsed.data.event_id ?? null,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      discount_type: parsed.data.discount_type,
      discount_value: parsed.data.discount_value,
      minimum_order_amount: parsed.data.minimum_order_amount,
      maximum_discount: parsed.data.maximum_discount ?? null,
      usage_limit: parsed.data.usage_limit ?? null,
      start_date: new Date(parsed.data.start_date).toISOString(),
      end_date: new Date(parsed.data.end_date).toISOString(),
      is_active: parsed.data.is_active,
    })
    .eq("id", promotionId)
    .eq("business_id", businessId)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ promotion: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ businessId: string; promotionId: string }> }
) {
  const { businessId, promotionId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { error } = await ctx.supabase
    .from("promotions")
    .delete()
    .eq("id", promotionId)
    .eq("business_id", businessId);

  if (error) {
    return NextResponse.json(
      {
        error:
          "Cannot delete promotion with existing customer redemptions. Deactivate it instead.",
      },
      { status: 409 }
    );
  }

  return NextResponse.json({ deleted: true });
}
