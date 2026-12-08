import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth";
import { getIncomingPendingOwnershipTransfers } from "@/lib/queries";

export async function GET() {
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const transfers = await getIncomingPendingOwnershipTransfers(ctx.profile.id);
  return NextResponse.json({ transfers });
}
