import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { getBusinessManagementData } from "@/lib/queries";
import { requestOwnershipTransferSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner"], {
    allowClosed: true,
  });
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const data = await getBusinessManagementData(businessId);
  return NextResponse.json(data);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = requestOwnershipTransferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid ownership transfer request.",
      },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase.rpc(
    "request_business_ownership_transfer",
    {
      p_business_id: businessId,
      p_to_user_id: parsed.data.to_user_id,
      p_notes: parsed.data.notes ?? null,
      p_expires_in_days: parsed.data.expires_in_days,
    }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ transfer: data }, { status: 201 });
}
