import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { categorySchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; categoryId: string }> }
) {
  const { businessId, categoryId } = await context.params;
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
    .update({
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      is_active: parsed.data.is_active,
    })
    .eq("id", categoryId)
    .eq("business_id", businessId)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ category: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ businessId: string; categoryId: string }> }
) {
  const { businessId, categoryId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { count } = await ctx.supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .eq("category_id", categoryId);

  if ((count ?? 0) > 0) {
    return NextResponse.json(
      {
        error:
          "Cannot delete category while products still belong to it. Deactivate it or move products first.",
      },
      { status: 409 }
    );
  }

  const { error } = await ctx.supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .eq("business_id", businessId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ deleted: true });
}
