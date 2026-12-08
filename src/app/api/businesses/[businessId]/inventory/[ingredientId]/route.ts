import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { z } from "zod";

const updateIngSchema = z.object({
  name: z.string().trim().min(2).max(100),
  unit: z.string().trim().min(1).max(20),
  reorder_level: z.number().min(0),
  is_active: z.boolean().default(true),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; ingredientId: string }> }
) {
  const { businessId, ingredientId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateIngSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid ingredient." },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("ingredients")
    .update(parsed.data)
    .eq("id", ingredientId)
    .eq("business_id", businessId)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ingredient: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ businessId: string; ingredientId: string }> }
) {
  const { businessId, ingredientId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { error } = await ctx.supabase
    .from("ingredients")
    .delete()
    .eq("id", ingredientId)
    .eq("business_id", businessId);

  if (error) {
    return NextResponse.json(
      {
        error:
          "Cannot delete ingredient with linked recipes or transaction history. Deactivate it instead.",
      },
      { status: 409 }
    );
  }

  return NextResponse.json({ deleted: true });
}
