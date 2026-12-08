import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireApiBusinessAccess } from "@/lib/auth";
import { staffInviteSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await context.params;
  const ctx = await requireApiBusinessAccess(
    businessId,
    ["owner", "manager"],
    { allowClosed: true }
  );
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { data, error } = await ctx.supabase
    .from("staff_invitations")
    .select(
      "id, business_id, invited_email, invited_role, status, invited_by, accepted_by, expires_at, created_at, accepted_at"
    )
    .eq("business_id", businessId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ invitations: data ?? [] });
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
  const parsed = staffInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid staff invitation." },
      { status: 400 }
    );
  }

  if (parsed.data.invited_role === "manager" && ctx.memberRole !== "owner") {
    return NextResponse.json(
      { error: "Only the business owner can invite a manager." },
      { status: 403 }
    );
  }

  // Generate unpredictable 32-byte raw token; store ONLY its SHA-256 hash in DB
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto
    .createHash("sha256")
    .update(rawToken)
    .digest("hex");

  const expiresAt = new Date(
    Date.now() + parsed.data.expires_in_days * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data, error } = await ctx.supabase
    .from("staff_invitations")
    .insert({
      business_id: businessId,
      invited_email: parsed.data.invited_email.toLowerCase(),
      invited_role: parsed.data.invited_role,
      token_hash: tokenHash,
      status: "pending",
      invited_by: ctx.profile.id,
      expires_at: expiresAt,
    })
    .select(
      "id, business_id, invited_email, invited_role, status, invited_by, accepted_by, expires_at, created_at, accepted_at"
    )
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Could not create staff invitation." },
      { status: 400 }
    );
  }

  const origin = new URL(request.url).origin;
  const inviteUrl = `${origin}/invitations/accept?token=${rawToken}`;

  return NextResponse.json(
    {
      invitation: data,
      inviteUrl,
    },
    { status: 201 }
  );
}
