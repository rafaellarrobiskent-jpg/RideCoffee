import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { z } from "zod";

const updateMemberSchema = z.object({
  member_role: z.enum(["manager", "barista", "staff"]),
  is_active: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; membershipId: string }> }
) {
  const { businessId, membershipId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid member role." },
      { status: 400 }
    );
  }

  const { data: target } = await ctx.supabase
    .from("business_memberships")
    .select("member_role, user_id")
    .eq("id", membershipId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (!target) {
    return NextResponse.json({ error: "Membership not found." }, { status: 404 });
  }
  if (target.member_role === "owner") {
    return NextResponse.json(
      { error: "Cannot change the business owner's role." },
      { status: 403 }
    );
  }
  if (ctx.memberRole !== "owner") {
    if (
      target.user_id === ctx.profile.id ||
      target.member_role === "manager" ||
      parsed.data.member_role === "manager"
    ) {
      return NextResponse.json(
        {
          error:
            "Managers can only update barista and staff roles, and cannot grant manager privileges.",
        },
        { status: 403 }
      );
    }
  }

  const { data, error } = await ctx.supabase
    .from("business_memberships")
    .update(parsed.data)
    .eq("id", membershipId)
    .eq("business_id", businessId)
    .select(
      "*, user:profiles!business_memberships_user_id_fkey(id, full_name, email, phone_number, avatar_url)"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ member: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ businessId: string; membershipId: string }> }
) {
  const { businessId, membershipId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { data: target } = await ctx.supabase
    .from("business_memberships")
    .select("member_role, user_id")
    .eq("id", membershipId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (!target) {
    return NextResponse.json({ error: "Membership not found." }, { status: 404 });
  }
  if (target.member_role === "owner") {
    return NextResponse.json(
      { error: "Cannot remove the business owner." },
      { status: 403 }
    );
  }
  if (
    ctx.memberRole !== "owner" &&
    (target.user_id === ctx.profile.id || target.member_role === "manager")
  ) {
    return NextResponse.json(
      { error: "Managers can only remove barista and staff memberships." },
      { status: 403 }
    );
  }

  const { error } = await ctx.supabase
    .from("business_memberships")
    .delete()
    .eq("id", membershipId)
    .eq("business_id", businessId)
    .neq("member_role", "owner");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ removed: true });
}
