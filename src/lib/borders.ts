import type { Profile, ProfileBorder, UserBorder } from "./types";

export const STARTER_BORDER_ID = "10000000-0000-4000-8000-000000000001";

export const STARTER_BORDER_META = {
  id: STARTER_BORDER_ID,
  name: "RideCoffee Starter Border",
  description:
    "Complimentary welcome border for every RideCoffee member — crafted in rich espresso brown, toasted caramel, creamy foam swirls, roasted coffee beans, and subtle gold leaf accents.",
  image_url: "/borders/ridecoffee-starter-border.svg",
} as const;

export type BorderCategory = "starter" | "event" | "legacy";

export function isStarterBorderId(borderId?: string | null): boolean {
  return borderId === STARTER_BORDER_ID;
}

export function getBorderCategory(
  border: Pick<ProfileBorder, "id" | "business_id"> | null | undefined,
  hasEventRewardLink = false
): BorderCategory {
  if (isStarterBorderId(border?.id)) {
    return "starter";
  }
  if (border?.business_id || hasEventRewardLink) {
    return "event";
  }
  return "legacy";
}

export function sortOwnedBordersStarterFirst(ownedBorders: UserBorder[]): UserBorder[] {
  return [...ownedBorders].sort((a, b) => {
    const aStarter = isStarterBorderId(a.border_id);
    const bStarter = isStarterBorderId(b.border_id);
    if (aStarter && !bStarter) return -1;
    if (!aStarter && bStarter) return 1;
    return new Date(b.earned_at).getTime() - new Date(a.earned_at).getTime();
  });
}

export interface EnsureStarterBorderResult {
  provisioned: boolean;
  granted: boolean;
  equipped: boolean;
  equipped_border_id: string | null;
}

export interface SupabaseLikeClient {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (col: string, val: string) => {
        order: (
          col: string,
          opts: { ascending: boolean }
        ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;
        maybeSingle: () => PromiseLike<{
          data: Record<string, unknown> | null;
          error: { message: string } | null;
        }>;
      };
    };
  };
  rpc: (
    fn: string,
    params?: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
}

/**
 * Calls the idempotent server RPC to ensure the current authenticated user
 * receives the starter border once (never overwriting existing selections).
 */
export async function ensureStarterBorderForUser(
  supabase: Pick<SupabaseLikeClient, "rpc">
): Promise<EnsureStarterBorderResult> {
  try {
    const { data, error } = await supabase.rpc("ensure_starter_profile_border");
    if (error || !data || typeof data !== "object") {
      return {
        provisioned: false,
        granted: false,
        equipped: false,
        equipped_border_id: null,
      };
    }

    const payload = data as Record<string, unknown>;
    return {
      provisioned: true,
      granted: Boolean(payload.granted),
      equipped: Boolean(payload.equipped),
      equipped_border_id:
        typeof payload.equipped_border_id === "string"
          ? payload.equipped_border_id
          : null,
    };
  } catch {
    return {
      provisioned: false,
      granted: false,
      equipped: false,
      equipped_border_id: null,
    };
  }
}

/**
 * Loads permanently collected borders for a profile and ensures the free
 * starter border has been granted once if missing.
 */
export async function loadUserBordersWithStarter(
  supabase: SupabaseLikeClient,
  profile: Profile
): Promise<{
  profile: Profile;
  ownedBorders: UserBorder[];
  starterProvisioned: boolean;
}> {
  const fetchOwned = async () => {
    const { data } = await supabase
      .from("user_borders")
      .select("*, border:profile_borders(*, business:businesses(id, name, slug))")
      .eq("user_id", profile.id)
      .order("earned_at", { ascending: false });
    return sortOwnedBordersStarterFirst((data ?? []) as UserBorder[]);
  };

  let ownedBorders = await fetchOwned();
  const alreadyOwnsStarter = ownedBorders.some((ub) =>
    isStarterBorderId(ub.border_id)
  );

  if (alreadyOwnsStarter) {
    return { profile, ownedBorders, starterProvisioned: true };
  }

  const ensureResult = await ensureStarterBorderForUser(supabase);
  if (!ensureResult.provisioned) {
    const { data: starterRow } = await supabase
      .from("profile_borders")
      .select("id")
      .eq("id", STARTER_BORDER_ID)
      .maybeSingle();
    return {
      profile,
      ownedBorders,
      starterProvisioned: Boolean(starterRow),
    };
  }

  if (ensureResult.granted) {
    ownedBorders = await fetchOwned();
  }

  let updatedProfile = profile;
  if (
    ensureResult.equipped_border_id &&
    ensureResult.equipped_border_id !== profile.equipped_border_id
  ) {
    const matchedBorder =
      ownedBorders.find((ub) => ub.border_id === ensureResult.equipped_border_id)
        ?.border ?? null;
    updatedProfile = {
      ...profile,
      equipped_border_id: ensureResult.equipped_border_id,
      equipped_border: matchedBorder,
    };
  }

  return {
    profile: updatedProfile,
    ownedBorders,
    starterProvisioned: true,
  };
}
