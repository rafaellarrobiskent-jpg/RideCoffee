import { NextResponse } from "next/server";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  if (!hasSupabaseEnv()) {
    return NextResponse.json({ promotions: [], configured: false });
  }

  const { searchParams } = new URL(request.url);
  const businessId = searchParams.get("business_id")?.trim();

  if (!businessId) {
    return NextResponse.json({ promotions: [] });
  }

  const supabase = await createServerSupabaseClient();
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from("promotions")
    .select("*, event:events(id, title, event_status, start_date, end_date)")
    .eq("business_id", businessId)
    .eq("is_active", true)
    .lte("start_date", nowIso)
    .gte("end_date", nowIso)
    .order("end_date", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const active = (data ?? []).filter((p) => {
    if (!p.event) return true;
    const now = Date.now();
    return (
      p.event.event_status === "published" &&
      new Date(p.event.start_date).getTime() <= now &&
      new Date(p.event.end_date).getTime() >= now
    );
  });

  return NextResponse.json({ promotions: active });
}
