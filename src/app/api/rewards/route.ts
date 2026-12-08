import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth";
import {
  loadUserBordersWithStarter,
  STARTER_BORDER_ID,
  type SupabaseLikeClient,
} from "@/lib/borders";
import { equipBorderSchema } from "@/lib/validation";

export async function GET() {
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const state = await loadUserBordersWithStarter(
    ctx.supabase as unknown as SupabaseLikeClient,
    ctx.profile
  );

  return NextResponse.json({
    equipped_border_id: state.profile.equipped_border_id,
    starter_border_id: STARTER_BORDER_ID,
    starter_provisioned: state.starterProvisioned,
    owned_borders: state.ownedBorders,
  });
}

export async function PATCH(request: Request) {
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = equipBorderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid border action payload." },
      { status: 400 }
    );
  }

  const borderId: string | null =
    parsed.data.action === "unequip" ? null : (parsed.data.border_id ?? null);

  let equippedBorder: Record<string, unknown> | null = null;

  if (borderId !== null) {
    const { data: owned } = await ctx.supabase
      .from("user_borders")
      .select("border_id, border:profile_borders(*, business:businesses(id, name, slug))")
      .eq("user_id", ctx.profile.id)
      .eq("border_id", borderId)
      .maybeSingle();

    if (!owned) {
      return NextResponse.json(
        { error: "You can only equip borders you permanently own." },
        { status: 403 }
      );
    }

    equippedBorder =
      owned.border && !Array.isArray(owned.border)
        ? (owned.border as Record<string, unknown>)
        : null;
  }

  const { data, error } = await ctx.supabase
    .from("profiles")
    .update({ equipped_border_id: borderId })
    .eq("id", ctx.profile.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({
    profile: { ...data, equipped_border: equippedBorder },
    equipped_border: equippedBorder,
  });
}
