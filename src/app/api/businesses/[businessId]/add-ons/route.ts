import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { addOnSchema } from "@/lib/validation";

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
    .from("add_ons")
    .select("*")
    .eq("business_id", businessId)
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ addOns: data ?? [] });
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
  const parsed = addOnSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid add-on payload." },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("add_ons")
    .insert({
      business_id: businessId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      is_available: parsed.data.is_available,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ addOn: data }, { status: 201 });
}
