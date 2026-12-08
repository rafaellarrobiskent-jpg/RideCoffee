import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { addOnSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; addOnId: string }> }
) {
  const { businessId, addOnId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = addOnSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid add-on payload." },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("add_ons")
    .update({
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      is_available: parsed.data.is_available,
    })
    .eq("id", addOnId)
    .eq("business_id", businessId)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ addOn: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ businessId: string; addOnId: string }> }
) {
  const { businessId, addOnId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { error } = await ctx.supabase
    .from("add_ons")
    .delete()
    .eq("id", addOnId)
    .eq("business_id", businessId);

  if (error) {
    return NextResponse.json(
      {
        error:
          "Cannot delete add-on while referenced by products or past orders. Disable it instead.",
      },
      { status: 409 }
    );
  }

  return NextResponse.json({ deleted: true });
}
