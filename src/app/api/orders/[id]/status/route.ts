import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth";
import { updateOrderStatusSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateOrderStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid status payload." },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase.rpc("transition_order_status", {
    p_order_id: id,
    p_new_status: parsed.data.new_status,
    p_notes: parsed.data.notes ?? null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ result: data });
}
