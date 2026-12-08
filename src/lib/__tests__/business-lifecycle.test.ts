import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultLandingRoute } from "../domain";

const mockRequireApiBusinessAccess = vi.fn();
const mockGetApiAuthContext = vi.fn();

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    requireApiBusinessAccess: (...args: unknown[]) =>
      mockRequireApiBusinessAccess(...args),
    getApiAuthContext: (...args: unknown[]) => mockGetApiAuthContext(...args),
  };
});

import { POST as requestTransferPost } from "@/app/api/businesses/[businessId]/ownership-transfer/route";
import { POST as respondTransferPost } from "@/app/api/businesses/ownership-transfers/[transferId]/respond/route";
import { POST as closeBusinessPost } from "@/app/api/businesses/[businessId]/close/route";
import { POST as createBusinessPost } from "@/app/api/businesses/route";
import { PATCH as updateBusinessSettingsPatch } from "@/app/api/businesses/[businessId]/route";
import {
  GET as getInvitationsGet,
  POST as createInvitationPost,
} from "@/app/api/businesses/[businessId]/invitations/route";

const BIZ_ID = "11111111-1111-4111-8111-111111111111";
const USER_1 = "22222222-2222-4222-8222-222222222222";
const USER_2 = "33333333-3333-4333-8333-333333333333";
const TRANSFER_ID = "44444444-4444-4444-8444-444444444444";

describe("Business Retirement, Ownership Transfer & Re-registration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks unauthorized users from initiating ownership transfer or closing another user's business", async () => {
    mockRequireApiBusinessAccess.mockResolvedValue({
      error: "Forbidden: you do not have permission for this business workspace.",
      status: 403,
      supabase: null,
      business: null,
      memberRole: null,
    });

    const transferRes = await requestTransferPost(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/ownership-transfer`, {
        method: "POST",
        body: JSON.stringify({ to_user_id: USER_2 }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(transferRes.status).toBe(403);
    expect(mockRequireApiBusinessAccess).toHaveBeenCalledWith(BIZ_ID, ["owner"]);

    const closeRes = await closeBusinessPost(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/close`, {
        method: "POST",
        body: JSON.stringify({
          confirm_business_name: "Kent Coffee Corner",
          acknowledge_permanent: true,
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(closeRes.status).toBe(403);
    expect(mockRequireApiBusinessAccess).toHaveBeenCalledWith(BIZ_ID, ["owner"]);
  });

  it("allows owner to send an ownership transfer request to an eligible member", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        transfer_id: TRANSFER_ID,
        business_id: BIZ_ID,
        to_user_id: USER_2,
        status: "pending",
      },
      error: null,
    });

    mockRequireApiBusinessAccess.mockResolvedValue({
      error: null,
      status: 200,
      supabase: { rpc },
      business: { id: BIZ_ID, name: "CoffeeGrab", business_status: "approved" },
      memberRole: "owner",
    });

    const res = await requestTransferPost(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/ownership-transfer`, {
        method: "POST",
        body: JSON.stringify({
          to_user_id: USER_2,
          notes: "Promoting lead manager",
          expires_in_days: 7,
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );

    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("request_business_ownership_transfer", {
      p_business_id: BIZ_ID,
      p_to_user_id: USER_2,
      p_notes: "Promoting lead manager",
      p_expires_in_days: 7,
    });
  });

  it("requires explicit acceptance/decline/cancel via respond_business_ownership_transfer RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        transfer_id: TRANSFER_ID,
        business_id: BIZ_ID,
        accepted: true,
        status: "accepted",
        previous_owner_account_type: "customer",
      },
      error: null,
    });

    mockGetApiAuthContext.mockResolvedValue({
      error: null,
      status: 200,
      supabase: { rpc },
      user: { id: USER_2 },
      profile: { id: USER_2, account_type: "customer" },
    });

    const acceptRes = await respondTransferPost(
      new Request(`http://localhost/api/businesses/ownership-transfers/${TRANSFER_ID}/respond`, {
        method: "POST",
        body: JSON.stringify({ action: "accept" }),
      }),
      { params: Promise.resolve({ transferId: TRANSFER_ID }) }
    );

    expect(acceptRes.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("respond_business_ownership_transfer", {
      p_transfer_id: TRANSFER_ID,
      p_accept: true,
    });

    await respondTransferPost(
      new Request(`http://localhost/api/businesses/ownership-transfers/${TRANSFER_ID}/respond`, {
        method: "POST",
        body: JSON.stringify({ action: "cancel" }),
      }),
      { params: Promise.resolve({ transferId: TRANSFER_ID }) }
    );

    expect(rpc).toHaveBeenCalledWith("cancel_business_ownership_transfer", {
      p_transfer_id: TRANSFER_ID,
    });
  });

  it("requires exact business name match before calling close_business RPC and preserves account continuity", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        business_id: BIZ_ID,
        business_status: "closed",
        owner_account_type: "customer",
      },
      error: null,
    });

    mockRequireApiBusinessAccess.mockResolvedValue({
      error: null,
      status: 200,
      supabase: { rpc },
      business: {
        id: BIZ_ID,
        name: "Kent Coffee Corner",
        business_status: "approved",
      },
      memberRole: "owner",
    });

    const mismatchRes = await closeBusinessPost(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/close`, {
        method: "POST",
        body: JSON.stringify({
          confirm_business_name: "Wrong Name",
          acknowledge_permanent: true,
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(mismatchRes.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();

    const validRes = await closeBusinessPost(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/close`, {
        method: "POST",
        body: JSON.stringify({
          confirm_business_name: "kent coffee corner",
          acknowledge_permanent: true,
          reason: "Retiring shop cleanly",
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    const body = await validRes.json();
    expect(validRes.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("close_business", {
      p_business_id: BIZ_ID,
      p_reason: "Retiring shop cleanly",
    });
    expect(body.closure.owner_account_type).toBe("customer");
  });

  it("activates newly registered and re-registered businesses immediately as approved and active", async () => {
    const single = vi.fn().mockResolvedValue({
      data: {
        id: "55555555-5555-4555-8555-555555555555",
        owner_id: USER_1,
        name: "Another Coffee Shop",
        slug: "another-coffee-shop",
        business_status: "approved",
        is_active: true,
      },
      error: null,
    });
    const insertSelect = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select: insertSelect });
    const slugMaybeSingle = vi.fn().mockResolvedValue({ data: null });
    const slugEq = vi.fn().mockReturnValue({ maybeSingle: slugMaybeSingle });
    const slugSelect = vi.fn().mockReturnValue({ eq: slugEq });

    const from = vi.fn(() => ({
      select: slugSelect,
      insert,
    }));

    mockGetApiAuthContext.mockResolvedValue({
      error: null,
      status: 200,
      supabase: { from },
      user: { id: USER_1 },
      profile: { id: USER_1, account_type: "customer" },
    });

    const res = await createBusinessPost(
      new Request("http://localhost/api/businesses", {
        method: "POST",
        body: JSON.stringify({
          name: "Another Coffee Shop",
          slug: "another-coffee-shop",
          business_type: "Specialty Coffee Shop",
          address: "456 Bonifacio St",
          contact_number: "09171234567",
          email: "shop@example.com",
          operating_hours: "7am - 8pm",
        }),
      })
    );

    const payload = await res.json();
    expect(res.status).toBe(201);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        owner_id: USER_1,
        business_status: "approved",
        is_active: true,
      })
    );
    expect(payload.business.business_status).toBe("approved");
    expect(payload.business.is_active).toBe(true);
  });

  it("allows business owner to pause or reopen storefront while preventing unauthorized or status-tampering updates", async () => {
    mockRequireApiBusinessAccess.mockResolvedValue({
      error: "Forbidden: you do not have permission for this business workspace.",
      status: 403,
      supabase: null,
      business: null,
      memberRole: null,
    });

    const nonOwnerRes = await updateBusinessSettingsPatch(
      new Request(`http://localhost/api/businesses/${BIZ_ID}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: "CoffeeGrab",
          slug: "coffeegrab",
          business_type: "Specialty Coffee Shop",
          address: "123 Bonifacio St",
          contact_number: "09171234567",
          email: "owner@example.com",
          operating_hours: "8am - 6pm",
          is_active: false,
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(nonOwnerRes.status).toBe(403);
    expect(mockRequireApiBusinessAccess).toHaveBeenCalledWith(BIZ_ID, ["owner"]);

    const single = vi
      .fn()
      .mockResolvedValueOnce({
        data: { id: BIZ_ID, business_status: "approved", is_active: false },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { id: BIZ_ID, business_status: "approved", is_active: true },
        error: null,
      });
    const select = vi.fn().mockReturnValue({ single });
    const eq = vi.fn().mockReturnValue({ select });
    const update = vi.fn().mockReturnValue({ eq });

    const from = vi.fn(() => ({ update }));

    mockRequireApiBusinessAccess.mockResolvedValue({
      error: null,
      status: 200,
      supabase: { from },
      business: {
        id: BIZ_ID,
        slug: "coffeegrab",
        business_status: "approved",
        is_active: true,
      },
      memberRole: "owner",
    });

    const pauseRes = await updateBusinessSettingsPatch(
      new Request(`http://localhost/api/businesses/${BIZ_ID}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: "CoffeeGrab",
          slug: "coffeegrab",
          business_type: "Specialty Coffee Shop",
          address: "123 Bonifacio St",
          contact_number: "09171234567",
          email: "owner@example.com",
          operating_hours: "8am - 6pm",
          is_active: false,
          business_status: "closed",
          owner_id: USER_2,
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(pauseRes.status).toBe(200);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        is_active: false,
      })
    );
    expect(update).toHaveBeenCalledWith(
      expect.not.objectContaining({
        business_status: expect.anything(),
        owner_id: expect.anything(),
      })
    );

    const reopenRes = await updateBusinessSettingsPatch(
      new Request(`http://localhost/api/businesses/${BIZ_ID}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: "CoffeeGrab",
          slug: "coffeegrab",
          business_type: "Specialty Coffee Shop",
          address: "123 Bonifacio St",
          contact_number: "09171234567",
          email: "owner@example.com",
          operating_hours: "8am - 6pm",
          is_active: true,
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(reopenRes.status).toBe(200);
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        is_active: true,
      })
    );
  });

  it("blocks enabling storefront visibility on suspended or rejected shops and returns 403 on closed-shop invitation POST", async () => {
    const update = vi.fn();
    mockRequireApiBusinessAccess.mockResolvedValueOnce({
      error: null,
      status: 200,
      supabase: { from: vi.fn(() => ({ update })) },
      business: {
        id: BIZ_ID,
        slug: "coffeegrab",
        business_status: "suspended",
        is_active: false,
      },
      memberRole: "owner",
    });

    const enableSuspendedRes = await updateBusinessSettingsPatch(
      new Request(`http://localhost/api/businesses/${BIZ_ID}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: "CoffeeGrab",
          slug: "coffeegrab",
          business_type: "Specialty Coffee Shop",
          address: "123 Bonifacio St",
          contact_number: "09171234567",
          email: "owner@example.com",
          operating_hours: "8am - 6pm",
          is_active: true,
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(enableSuspendedRes.status).toBe(403);
    expect(update).not.toHaveBeenCalled();

    const single = vi.fn().mockResolvedValue({
      data: { id: BIZ_ID, business_status: "rejected", is_active: false },
      error: null,
    });
    const rejectedUpdate = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single }) }),
    });
    mockRequireApiBusinessAccess.mockResolvedValueOnce({
      error: null,
      status: 200,
      supabase: { from: vi.fn(() => ({ update: rejectedUpdate })) },
      business: {
        id: BIZ_ID,
        slug: "coffeegrab",
        business_status: "rejected",
        is_active: false,
      },
      memberRole: "owner",
    });

    const editRejectedRes = await updateBusinessSettingsPatch(
      new Request(`http://localhost/api/businesses/${BIZ_ID}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: "CoffeeGrab",
          slug: "coffeegrab",
          business_type: "Specialty Coffee Shop",
          address: "123 Bonifacio St",
          contact_number: "09171234567",
          email: "owner@example.com",
          operating_hours: "9am - 5pm",
          is_active: false,
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(editRejectedRes.status).toBe(200);
    expect(rejectedUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        is_active: false,
      })
    );

    mockRequireApiBusinessAccess.mockResolvedValueOnce({
      error:
        "This coffee business has been permanently closed and is preserved in read-only archive mode.",
      status: 403,
      supabase: null,
      business: null,
      memberRole: null,
    });

    const closedInvitePostRes = await createInvitationPost(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/invitations`, {
        method: "POST",
        body: JSON.stringify({
          invited_email: "staff@example.com",
          invited_role: "barista",
        }),
      }),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(closedInvitePostRes.status).toBe(403);
    expect(mockRequireApiBusinessAccess).toHaveBeenLastCalledWith(
      BIZ_ID,
      ["owner", "manager"]
    );

    const order = vi.fn().mockResolvedValue({ data: [], error: null });
    const eq = vi.fn().mockReturnValue({ order });
    const select = vi.fn().mockReturnValue({ eq });
    mockRequireApiBusinessAccess.mockResolvedValueOnce({
      error: null,
      status: 200,
      supabase: { from: vi.fn(() => ({ select })) },
      business: { id: BIZ_ID, business_status: "closed" },
      memberRole: "owner",
    });

    const closedInviteGetRes = await getInvitationsGet(
      new Request(`http://localhost/api/businesses/${BIZ_ID}/invitations`),
      { params: Promise.resolve({ businessId: BIZ_ID }) }
    );
    expect(closedInviteGetRes.status).toBe(200);
    expect(mockRequireApiBusinessAccess).toHaveBeenLastCalledWith(
      BIZ_ID,
      ["owner", "manager"],
      { allowClosed: true }
    );
  });

  it("preserves multi-business and customer routing transitions across retirement", () => {
    // Still owns another active business after retiring from one
    expect(
      getDefaultLandingRoute(
        { account_type: "business_owner" },
        [{ member_role: "owner", is_active: true }]
      )
    ).toBe("/owner");

    // Retired from only business -> account_type synced back to customer, retains customer orders/rewards
    expect(
      getDefaultLandingRoute(
        { account_type: "customer" },
        [{ member_role: "staff", is_active: false }]
      )
    ).toBe("/account");

    // Retired from only owned business, but remains barista at another shop
    expect(
      getDefaultLandingRoute(
        { account_type: "customer" },
        [{ member_role: "barista", is_active: true }]
      )
    ).toBe("/staff");
  });
});
