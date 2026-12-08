import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth";
import { respondOwnershipTransferSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ transferId: string }> }
) {
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { transferId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = respondOwnershipTransferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid transfer action." },
      { status: 400 }
    );
  }

  if (parsed.data.action === "cancel") {
    const { data, error } = await ctx.supabase.rpc(
      "cancel_business_ownership_transfer",
      { p_transfer_id: transferId }
    );
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ result: data });
  }

  const { data, error } = await ctx.supabase.rpc(
    "respond_business_ownership_transfer",
    {
      p_transfer_id: transferId,
      p_accept: parsed.data.action === "accept",
    }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ result: data });
}
