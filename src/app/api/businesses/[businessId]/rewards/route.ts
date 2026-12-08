import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { STARTER_BORDER_ID } from "@/lib/borders";
import { eventRewardSchema, profileBorderSchema } from "@/lib/validation";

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

  const [bordersRes, rewardsRes] = await Promise.all([
    ctx.supabase
      .from("profile_borders")
      .select("*")
      .or(`business_id.eq.${businessId},business_id.is.null`)
      .neq("id", STARTER_BORDER_ID)
      .order("created_at", { ascending: false }),
    ctx.supabase
      .from("event_rewards")
      .select("*, event:events(*), profile_border:profile_borders(*)")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false }),
  ]);

  if (bordersRes.error || rewardsRes.error) {
    return NextResponse.json(
      { error: bordersRes.error?.message ?? rewardsRes.error?.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    borders: bordersRes.data ?? [],
    eventRewards: rewardsRes.data ?? [],
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (body.type === "event_reward") {
    const parsed = eventRewardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid event reward." },
        { status: 400 }
      );
    }

    if (parsed.data.profile_border_id === STARTER_BORDER_ID) {
      return NextResponse.json(
        {
          error:
            "The RideCoffee Starter Border is granted automatically to every user and cannot be assigned as a business event reward.",
        },
        { status: 400 }
      );
    }

    const { data, error } = await ctx.supabase
      .from("event_rewards")
      .insert({
        business_id: businessId,
        event_id: parsed.data.event_id,
        profile_border_id: parsed.data.profile_border_id,
        required_completed_orders: parsed.data.required_completed_orders,
      })
      .select("*, event:events(*), profile_border:profile_borders(*)")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ eventReward: data }, { status: 201 });
  }

  const parsed = profileBorderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid border payload." },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("profile_borders")
    .insert({
      business_id: businessId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      image_url: parsed.data.image_url,
      is_active: parsed.data.is_active,
      created_by: ctx.profile.id,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ border: data }, { status: 201 });
}
