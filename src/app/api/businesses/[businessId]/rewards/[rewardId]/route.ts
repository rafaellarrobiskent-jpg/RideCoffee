import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ businessId: string; rewardId: string }> }
) {
  const { businessId, rewardId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");

  if (type === "border") {
    const { count } = await ctx.supabase
      .from("user_borders")
      .select("border_id", { count: "exact", head: true })
      .eq("border_id", rewardId);

    if ((count ?? 0) > 0) {
      return NextResponse.json(
        {
          error:
            "Customers already permanently own this border. Deactivate it instead of deleting.",
        },
        { status: 409 }
      );
    }

    const { error } = await ctx.supabase
      .from("profile_borders")
      .delete()
      .eq("id", rewardId)
      .eq("business_id", businessId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ deleted: true });
  }

  const { error } = await ctx.supabase
    .from("event_rewards")
    .delete()
    .eq("id", rewardId)
    .eq("business_id", businessId);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deleted: true });
}
