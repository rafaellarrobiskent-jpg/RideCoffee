import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { closeBusinessSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner"]);
  if (ctx.error || !ctx.supabase || !ctx.business) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = closeBusinessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid closure confirmation." },
      { status: 400 }
    );
  }

  if (
    parsed.data.confirm_business_name.trim().toLowerCase() !==
    ctx.business.name.trim().toLowerCase()
  ) {
    return NextResponse.json(
      {
        error: `Please enter the exact business name "${ctx.business.name}" to confirm permanent closure.`,
      },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase.rpc("close_business", {
    p_business_id: businessId,
    p_reason: parsed.data.reason ?? null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ closure: data });
}
