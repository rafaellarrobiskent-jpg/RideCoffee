import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ businessId: string; invitationId: string }> }
) {
  const { businessId, invitationId } = await context.params;
  const ctx = await requireApiBusinessAccess(businessId, ["owner", "manager"]);
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { data: existingInv } = await ctx.supabase
    .from("staff_invitations")
    .select("invited_role, status")
    .eq("id", invitationId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (!existingInv) {
    return NextResponse.json({ error: "Invitation not found." }, { status: 404 });
  }
  if (existingInv.invited_role === "manager" && ctx.memberRole !== "owner") {
    return NextResponse.json(
      { error: "Only the business owner can revoke a manager invitation." },
      { status: 403 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("staff_invitations")
    .update({ status: "revoked" })
    .eq("id", invitationId)
    .eq("business_id", businessId)
    .eq("status", "pending")
    .select(
      "id, business_id, invited_email, invited_role, status, invited_by, accepted_by, expires_at, created_at, accepted_at"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ invitation: data });
}
