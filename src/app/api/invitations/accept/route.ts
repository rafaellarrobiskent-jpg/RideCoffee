import crypto from "crypto";
import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth";
import { z } from "zod";

const acceptSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token."),
});

export async function POST(request: Request) {
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = acceptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid invitation token." },
      { status: 400 }
    );
  }

  const tokenHash = crypto
    .createHash("sha256")
    .update(parsed.data.token)
    .digest("hex");

  const { data, error } = await ctx.supabase.rpc("accept_staff_invitation", {
    p_token_hash: tokenHash,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ membership: data });
}
