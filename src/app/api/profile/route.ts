import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth";
import { updateProfileSchema } from "@/lib/validation";

export async function PATCH(request: Request) {
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile data." },
      { status: 400 }
    );
  }

  if (parsed.data.equipped_border_id) {
    const { data: owned } = await ctx.supabase
      .from("user_borders")
      .select("border_id")
      .eq("user_id", ctx.profile.id)
      .eq("border_id", parsed.data.equipped_border_id)
      .maybeSingle();

    if (!owned) {
      return NextResponse.json(
        { error: "Cannot equip a border you do not permanently own." },
        { status: 403 }
      );
    }
  }

  const updatePayload: Record<string, string | null> = {
    full_name: parsed.data.full_name,
    phone_number: parsed.data.phone_number ?? null,
  };
  if (parsed.data.avatar_url !== undefined) {
    updatePayload.avatar_url = parsed.data.avatar_url || null;
  }
  if (parsed.data.equipped_border_id !== undefined) {
    updatePayload.equipped_border_id = parsed.data.equipped_border_id;
  }

  const { data, error } = await ctx.supabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", ctx.profile.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ profile: data });
}
