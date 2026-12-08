import fs from "fs";
import path from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getBorderCategory,
  isStarterBorderId,
  loadUserBordersWithStarter,
  sortOwnedBordersStarterFirst,
  STARTER_BORDER_ID,
  STARTER_BORDER_META,
  type SupabaseLikeClient,
} from "../borders";
import { equipBorderSchema } from "../validation";
import type { Profile, UserBorder } from "../types";

const mockGetApiAuthContext = vi.fn();
const mockRequireApiBusinessAccess = vi.fn();

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    getApiAuthContext: (...args: unknown[]) => mockGetApiAuthContext(...args),
    requireApiBusinessAccess: (...args: unknown[]) =>
      mockRequireApiBusinessAccess(...args),
  };
});

import { GET as getRewards, PATCH as patchRewards } from "@/app/api/rewards/route";
import { PATCH as patchProfile } from "@/app/api/profile/route";
import {
  GET as getBusinessRewards,
  POST as postBusinessRewards,
} from "@/app/api/businesses/[businessId]/rewards/route";

const rootDir = process.cwd();
const USER_ID = "22222222-2222-4222-8222-222222222222";
const BIZ_ID = "11111111-1111-4111-8111-111111111111";
const EVENT_ID = "33333333-3333-4333-8333-333333333333";
const EVENT_BORDER_ID = "44444444-4444-4444-8444-444444444444";
const UNOWNED_BORDER_ID = "55555555-5555-4555-8555-555555555555";

const BASE_PROFILE: Profile = {
  id: USER_ID,
  full_name: "Test Barista",
  email: "barista@ridecoffee.test",
  phone_number: null,
  avatar_url: null,
  account_type: "customer",
  equipped_border_id: null,
  created_at: "2026-12-08T00:00:00Z",
  updated_at: "2026-12-08T00:00:00Z",
};

const STARTER_USER_BORDER: UserBorder = {
  user_id: USER_ID,
  border_id: STARTER_BORDER_ID,
  event_reward_id: null,
  earned_at: "2026-12-08T00:00:00Z",
  border: {
    id: STARTER_BORDER_ID,
    business_id: null,
    name: STARTER_BORDER_META.name,
    description: STARTER_BORDER_META.description,
    image_url: STARTER_BORDER_META.image_url,
    is_active: true,
    created_by: null,
    created_at: "2026-12-08T00:00:00Z",
  },
};

const EVENT_USER_BORDER: UserBorder = {
  user_id: USER_ID,
  border_id: EVENT_BORDER_ID,
  event_reward_id: "66666666-6666-4666-8666-666666666666",
  earned_at: "2026-12-08T02:00:00Z",
  border: {
    id: EVENT_BORDER_ID,
    business_id: BIZ_ID,
    name: "Roaster Gala Halo",
    description: "Earned during shop opening event.",
    image_url: "https://example.com/roaster-halo.png",
    is_active: true,
    created_by: USER_ID,
    created_at: "2026-12-08T01:00:00Z",
    business: { id: BIZ_ID, name: "Kopi Haven", slug: "kopi-haven" },
  },
};

describe("Starter profile border asset, migration & domain helpers", () => {
  it("ships an original SVG starter border asset matching RideCoffee Starter Border metadata", () => {
    const svgPath = path.join(rootDir, "public", "borders", "ridecoffee-starter-border.svg");
    expect(fs.existsSync(svgPath)).toBe(true);
    expect(
      fs.existsSync(path.join(rootDir, "public", "borders", "sonat-crema-crest.svg"))
    ).toBe(false);
    const svgContent = fs.readFileSync(svgPath, "utf8");
    expect(svgContent).toContain("<svg");
    expect(svgContent).toContain("RideCoffee Starter Border");
    expect(svgContent).not.toMatch(/SonatCoffee|Sonat Crema Crest|Crema Crest/i);
    expect(STARTER_BORDER_META.name).toBe("RideCoffee Starter Border");
    expect(STARTER_BORDER_META.image_url).toBe("/borders/ridecoffee-starter-border.svg");
  });

  it("reuses existing tables/columns safely in 20261208_starter_profile_border.sql with least privilege and collision guards", () => {
    const migrationSql = fs.readFileSync(
      path.join(rootDir, "supabase", "migrations", "20261208_starter_profile_border.sql"),
      "utf8"
    );

    expect(migrationSql).not.toMatch(/\bCREATE TABLE\b/i);
    expect(migrationSql).not.toMatch(/\bALTER TABLE\b/i);
    expect(migrationSql).not.toMatch(/platform_admin|platform_role|is_platform_admin/i);
    expect(migrationSql).not.toMatch(/SonatCoffee|Sonat Crema Crest|Crema Crest|sonat-crema-crest/i);

    const fnCount = (migrationSql.match(/CREATE OR REPLACE FUNCTION\s+public\./gi) ?? []).length;
    const pinnedCount = (
      migrationSql.match(/SET search_path = pg_catalog, public, pg_temp/gi) ?? []
    ).length;
    expect(fnCount).toBe(2);
    expect(pinnedCount).toBe(2);

    expect(migrationSql).toContain(STARTER_BORDER_ID);
    expect(migrationSql).toContain("'RideCoffee Starter Border'");
    expect(migrationSql).toContain("'/borders/ridecoffee-starter-border.svg'");
    expect(migrationSql).toContain("Starter border UUID collision");
    expect(migrationSql).toContain("AND pb.business_id IS NULL\n      AND pb.is_active = TRUE");
    expect(migrationSql).toContain("ON CONFLICT (user_id, border_id) DO NOTHING");
    expect(migrationSql).toContain("AND equipped_border_id IS NULL");
    expect(migrationSql).toContain("FOR UPDATE");
    expect(migrationSql).toContain(
      "REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;"
    );
    expect(migrationSql).toContain(
      "GRANT EXECUTE ON FUNCTION public.ensure_starter_profile_border() TO authenticated;"
    );
  });

  it("clearly distinguishes starter borders from event-exclusive and legacy borders", () => {
    expect(isStarterBorderId(STARTER_BORDER_ID)).toBe(true);
    expect(isStarterBorderId(EVENT_BORDER_ID)).toBe(false);
    expect(
      getBorderCategory({ id: STARTER_BORDER_ID, business_id: null }, false)
    ).toBe("starter");
    expect(
      getBorderCategory({ id: EVENT_BORDER_ID, business_id: BIZ_ID }, false)
    ).toBe("event");
    expect(
      getBorderCategory({ id: UNOWNED_BORDER_ID, business_id: null }, true)
    ).toBe("event");
    expect(
      getBorderCategory({ id: UNOWNED_BORDER_ID, business_id: null }, false)
    ).toBe("legacy");

    const sorted = sortOwnedBordersStarterFirst([EVENT_USER_BORDER, STARTER_USER_BORDER]);
    expect(sorted.map((b) => b.border_id)).toEqual([
      STARTER_BORDER_ID,
      EVENT_BORDER_ID,
    ]);
  });

  it("validates equip and unequip payloads safely", () => {
    expect(
      equipBorderSchema.safeParse({ action: "equip", border_id: STARTER_BORDER_ID }).success
    ).toBe(true);
    expect(
      equipBorderSchema.safeParse({ action: "equip", border_id: null }).success
    ).toBe(true);
    expect(
      equipBorderSchema.safeParse({ action: "unequip" }).success
    ).toBe(true);
    expect(
      equipBorderSchema.safeParse({ action: "equip", border_id: "not-a-uuid" }).success
    ).toBe(false);
    expect(
      equipBorderSchema.safeParse({ action: "delete", border_id: null }).success
    ).toBe(false);
  });
});

describe("Starter border auto-assignment & equip/unequip routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("grants and auto-equips starter border once for existing account without overwriting existing selections", async () => {
    // 1. Existing user without starter border and without equipped border
    let callCount = 0;
    const supabaseMissingStarter = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockImplementation(async () => {
              callCount += 1;
              return {
                data: callCount === 1 ? [] : [STARTER_USER_BORDER],
                error: null,
              };
            }),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      }),
      rpc: vi.fn().mockResolvedValue({
        data: {
          granted: true,
          already_owned: false,
          equipped: true,
          border_id: STARTER_BORDER_ID,
          equipped_border_id: STARTER_BORDER_ID,
        },
        error: null,
      }),
    } as unknown as SupabaseLikeClient;

    const firstLoad = await loadUserBordersWithStarter(
      supabaseMissingStarter,
      BASE_PROFILE
    );
    expect(supabaseMissingStarter.rpc).toHaveBeenCalledWith("ensure_starter_profile_border");
    expect(firstLoad.starterProvisioned).toBe(true);
    expect(firstLoad.ownedBorders).toHaveLength(1);
    expect(firstLoad.profile.equipped_border_id).toBe(STARTER_BORDER_ID);

    // 2. User already owning starter border (including if unequipped to null or event border equipped): skips RPC
    const supabaseAlreadyOwned = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: [EVENT_USER_BORDER, STARTER_USER_BORDER],
              error: null,
            }),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      }),
      rpc: vi.fn(),
    } as unknown as SupabaseLikeClient;

    const secondLoad = await loadUserBordersWithStarter(supabaseAlreadyOwned, {
      ...BASE_PROFILE,
      equipped_border_id: EVENT_BORDER_ID,
    });
    expect(supabaseAlreadyOwned.rpc).not.toHaveBeenCalled();
    expect(secondLoad.profile.equipped_border_id).toBe(EVENT_BORDER_ID);

    // 3. Degrades safely when migration SQL is not applied yet
    const supabaseUnmigrated = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null }),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      }),
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: "Could not find the function public.ensure_starter_profile_border" },
      }),
    } as unknown as SupabaseLikeClient;

    const unmigratedLoad = await loadUserBordersWithStarter(
      supabaseUnmigrated,
      BASE_PROFILE
    );
    expect(unmigratedLoad.starterProvisioned).toBe(false);
    expect(unmigratedLoad.ownedBorders).toEqual([]);
  });

  it("allows equipping owned borders, switching, and unequipping while blocking unowned borders", async () => {
    const updatedProfileSingle = vi.fn().mockImplementation(async () => ({
      data: { ...BASE_PROFILE, equipped_border_id: EVENT_BORDER_ID },
      error: null,
    }));
    const profilesUpdateEq = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({ single: updatedProfileSingle }),
    });
    const profilesUpdate = vi.fn().mockReturnValue({ eq: profilesUpdateEq });

    const ownedLookup = vi.fn().mockImplementation(async () => ({
      data: { border_id: EVENT_BORDER_ID, border: EVENT_USER_BORDER.border },
      error: null,
    }));

    mockGetApiAuthContext.mockResolvedValue({
      error: null,
      status: 200,
      user: { id: USER_ID },
      profile: BASE_PROFILE,
      supabase: {
        from: vi.fn((table: string) => {
          if (table === "user_borders") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({ maybeSingle: ownedLookup }),
                }),
              }),
            };
          }
          return { update: profilesUpdate };
        }),
      },
    });

    // Equip owned event border
    const equipRes = await patchRewards(
      new Request("http://localhost/api/rewards", {
        method: "PATCH",
        body: JSON.stringify({ action: "equip", border_id: EVENT_BORDER_ID }),
      })
    );
    expect(equipRes.status).toBe(200);
    expect(profilesUpdate).toHaveBeenCalledWith({
      equipped_border_id: EVENT_BORDER_ID,
    });

    // Unequip using action: "unequip"
    updatedProfileSingle.mockResolvedValueOnce({
      data: { ...BASE_PROFILE, equipped_border_id: null },
      error: null,
    });
    const unequipRes = await patchRewards(
      new Request("http://localhost/api/rewards", {
        method: "PATCH",
        body: JSON.stringify({ action: "unequip" }),
      })
    );
    expect(unequipRes.status).toBe(200);
    expect(profilesUpdate).toHaveBeenLastCalledWith({
      equipped_border_id: null,
    });

    // Reject unowned border via /api/rewards
    ownedLookup.mockResolvedValueOnce({ data: null, error: null });
    const forbiddenRewardRes = await patchRewards(
      new Request("http://localhost/api/rewards", {
        method: "PATCH",
        body: JSON.stringify({ action: "equip", border_id: UNOWNED_BORDER_ID }),
      })
    );
    expect(forbiddenRewardRes.status).toBe(403);

    // Reject unowned border via /api/profile
    ownedLookup.mockResolvedValueOnce({ data: null, error: null });
    const forbiddenProfileRes = await patchProfile(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: "Test Barista",
          equipped_border_id: UNOWNED_BORDER_ID,
        }),
      })
    );
    expect(forbiddenProfileRes.status).toBe(403);
  });

  it("loads owned borders via GET /api/rewards and blocks businesses from assigning the starter border to event rewards", async () => {
    mockGetApiAuthContext.mockResolvedValue({
      error: null,
      status: 200,
      user: { id: USER_ID },
      profile: { ...BASE_PROFILE, equipped_border_id: STARTER_BORDER_ID },
      supabase: {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [STARTER_USER_BORDER],
                error: null,
              }),
            }),
          }),
        }),
        rpc: vi.fn(),
      },
    });

    const getRes = await getRewards();
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.starter_border_id).toBe(STARTER_BORDER_ID);
    expect(getBody.owned_borders).toHaveLength(1);

    // Business events rewards GET filters starter border while keeping legacy global compatibility
    const orFn = vi.fn();
    const neqFn = vi.fn();
    const orderBordersFn = vi.fn().mockResolvedValue({ data: [], error: null });
    orFn.mockReturnValue({ neq: neqFn });
    neqFn.mockReturnValue({ order: orderBordersFn });

    mockRequireApiBusinessAccess.mockResolvedValue({
      error: null,
      status: 200,
      profile: { ...BASE_PROFILE, account_type: "business_owner" },
      supabase: {
        from: vi.fn((table: string) => {
          if (table === "profile_borders") {
            return { select: vi.fn().mockReturnValue({ or: orFn }) };
          }
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          };
        }),
      },
    });

    const bizGetRes = await getBusinessRewards(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/rewards`),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(bizGetRes.status).toBe(200);
    expect(orFn).toHaveBeenCalledWith(`business_id.eq.${BIZ_ID},business_id.is.null`);
    expect(neqFn).toHaveBeenCalledWith("id", STARTER_BORDER_ID);

    // Reject starter border on business event_reward POST
    const bizPostStarterRes = await postBusinessRewards(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/rewards`, {
        method: "POST",
        body: JSON.stringify({
          type: "event_reward",
          event_id: EVENT_ID,
          profile_border_id: STARTER_BORDER_ID,
          required_completed_orders: 2,
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(bizPostStarterRes.status).toBe(400);
  });
});
