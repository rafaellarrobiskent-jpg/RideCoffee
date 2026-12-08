import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { businessSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, undefined, {
    allowClosed: true,
  });
  if (ctx.error || !ctx.business) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }
  return NextResponse.json({
    business: ctx.business,
    memberRole: ctx.memberRole,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner"]);
  if (ctx.error || !ctx.supabase || !ctx.business) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = businessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid business settings." },
      { status: 400 }
    );
  }

  if (parsed.data.slug !== ctx.business.slug) {
    const { data: conflict } = await ctx.supabase
      .from("businesses")
      .select("id")
      .eq("slug", parsed.data.slug)
      .neq("id", businessId)
      .maybeSingle();
    if (conflict) {
      return NextResponse.json(
        { error: "That business URL slug is already in use." },
        { status: 409 }
      );
    }
  }

  const canEnableStorefront = ctx.business.business_status === "approved";
  if (!canEnableStorefront && parsed.data.is_active === true) {
    return NextResponse.json(
      {
        error:
          "Storefront visibility can only be enabled when the business status is approved.",
      },
      { status: 403 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("businesses")
    .update({
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.description ?? null,
      business_type: parsed.data.business_type,
      logo_url: parsed.data.logo_url || null,
      address: parsed.data.address,
      contact_number: parsed.data.contact_number,
      email: parsed.data.email,
      operating_hours: parsed.data.operating_hours,
      is_active: canEnableStorefront
        ? (parsed.data.is_active ?? ctx.business.is_active)
        : false,
    })
    .eq("id", businessId)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ business: data });
}
