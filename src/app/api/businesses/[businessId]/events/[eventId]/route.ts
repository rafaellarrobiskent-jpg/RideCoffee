import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { eventSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; eventId: string }> }
) {
  const { businessId, eventId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid event payload." },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("events")
    .update({
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      banner_url: parsed.data.banner_url ?? null,
      start_date: new Date(parsed.data.start_date).toISOString(),
      end_date: new Date(parsed.data.end_date).toISOString(),
      event_status: parsed.data.event_status,
    })
    .eq("id", eventId)
    .eq("business_id", businessId)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ event: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ businessId: string; eventId: string }> }
) {
  const { businessId, eventId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { error } = await ctx.supabase
    .from("events")
    .delete()
    .eq("id", eventId)
    .eq("business_id", businessId);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deleted: true });
}
