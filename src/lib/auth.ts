import { redirect } from "next/navigation";
import { hasSupabaseEnv } from "./supabase/config";
import { createServerSupabaseClient } from "./supabase/server";
import type { Business, BusinessMembership, MemberRole, Profile } from "./types";

export interface UserContext {
  userId: string;
  email: string | null;
  profile: Profile;
  memberships: BusinessMembership[];
}

export async function getCurrentUserContext(): Promise<UserContext | null> {
  if (!hasSupabaseEnv()) {
    return null;
  }

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return null;
    }

    const [{ data: profile }, { data: memberships }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("business_memberships")
        .select("*, business:businesses(*)")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("joined_at", { ascending: false }),
    ]);

    if (!profile) {
      return null;
    }

    let equippedBorder = null;
    if (profile.equipped_border_id) {
      const { data: borderData } = await supabase
        .from("profile_borders")
        .select("*")
        .eq("id", profile.equipped_border_id)
        .maybeSingle();
      equippedBorder = borderData ?? null;
    }

    return {
      userId: user.id,
      email: user.email ?? profile.email ?? null,
      profile: { ...profile, equipped_border: equippedBorder } as Profile,
      memberships: (memberships ?? []) as BusinessMembership[],
    };
  } catch {
    return null;
  }
}

export async function requireAuthenticatedContext(nextPath = "/account") {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return ctx;
}

export async function requireBusinessAccess(
  businessId: string,
  allowedRoles: MemberRole[] = ["owner", "manager", "barista", "staff"],
  currentPath = "/owner"
) {
  const ctx = await requireAuthenticatedContext(currentPath);
  const supabase = await createServerSupabaseClient();

  const { data: business } = await supabase
    .from("businesses")
    .select("*")
    .eq("id", businessId)
    .maybeSingle();

  if (!business) {
    redirect("/owner");
  }

  const membership = ctx.memberships.find(
    (m) => m.business_id === businessId && m.is_active
  );

  // Owners always retain full access even if membership row lookup lagged
  const effectiveRole: MemberRole | null =
    business.owner_id === ctx.userId
      ? "owner"
      : membership?.member_role ?? null;

  if (!effectiveRole || !allowedRoles.includes(effectiveRole)) {
    redirect(ctx.memberships.length > 0 ? "/staff" : "/account");
  }

  return {
    ...ctx,
    supabase,
    business: business as Business,
    memberRole: effectiveRole,
  };
}

export async function getApiAuthContext() {
  if (!hasSupabaseEnv()) {
    return {
      error: "Supabase environment variables are not configured.",
      status: 503 as const,
      supabase: null,
      user: null,
      profile: null,
    };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: "Authentication required.",
      status: 401 as const,
      supabase,
      user: null,
      profile: null,
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return {
      error: "User profile record not found.",
      status: 403 as const,
      supabase,
      user,
      profile: null,
    };
  }

  return {
    error: null,
    status: 200 as const,
    supabase,
    user,
    profile: profile as Profile,
  };
}

export async function requireApiBusinessAccess(
  businessId: string,
  allowedRoles: MemberRole[] = ["owner", "manager", "barista", "staff"],
  options: { allowClosed?: boolean } = {}
) {
  const { allowClosed = false } = options;
  const ctx = await getApiAuthContext();
  if (ctx.error || !ctx.supabase || !ctx.profile) {
    return {
      ...ctx,
      business: null,
      memberRole: null as MemberRole | null,
    };
  }

  const [{ data: business }, { data: membership }] = await Promise.all([
    ctx.supabase.from("businesses").select("*").eq("id", businessId).maybeSingle(),
    ctx.supabase
      .from("business_memberships")
      .select("*")
      .eq("business_id", businessId)
      .eq("user_id", ctx.profile.id)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (!business) {
    return {
      error: "Business workspace not found.",
      status: 404 as const,
      supabase: ctx.supabase,
      user: ctx.user,
      profile: ctx.profile,
      business: null,
      memberRole: null as MemberRole | null,
    };
  }

  const effectiveRole: MemberRole | null =
    business.owner_id === ctx.profile.id
      ? "owner"
      : (membership?.member_role as MemberRole | undefined) ?? null;

  if (!effectiveRole || !allowedRoles.includes(effectiveRole)) {
    return {
      error: "Forbidden: you do not have permission for this business workspace.",
      status: 403 as const,
      supabase: ctx.supabase,
      user: ctx.user,
      profile: ctx.profile,
      business: null,
      memberRole: null as MemberRole | null,
    };
  }

  if (!allowClosed && business.business_status === "closed") {
    return {
      error:
        "This coffee business has been permanently closed and is preserved in read-only archive mode.",
      status: 403 as const,
      supabase: ctx.supabase,
      user: ctx.user,
      profile: ctx.profile,
      business: null,
      memberRole: null as MemberRole | null,
    };
  }

  return {
    error: null,
    status: 200 as const,
    supabase: ctx.supabase,
    user: ctx.user,
    profile: ctx.profile,
    business: business as Business,
    memberRole: effectiveRole,
  };
}
