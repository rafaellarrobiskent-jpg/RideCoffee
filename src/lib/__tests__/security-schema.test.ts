import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const rootDir = process.cwd();
const schemaSql = fs.readFileSync(path.join(rootDir, "supabase", "schema.sql"), "utf8");
const storageSql = fs.readFileSync(path.join(rootDir, "supabase", "storage.sql"), "utf8");

describe("Supabase schema security audit invariants", () => {
  it("enables RLS on all 23 application tables", () => {
    const tables = [
      "profiles",
      "businesses",
      "business_memberships",
      "staff_invitations",
      "categories",
      "events",
      "products",
      "product_sizes",
      "add_ons",
      "product_add_ons",
      "promotions",
      "orders",
      "order_items",
      "order_item_addons",
      "order_status_history",
      "ingredients",
      "product_ingredients",
      "inventory_transactions",
      "promotion_redemptions",
      "profile_borders",
      "event_rewards",
      "user_borders",
      "business_ownership_transfers",
    ];

    for (const table of tables) {
      expect(schemaSql).toContain(
        `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`
      );
    }
  });

  it("blocks direct INSERT/UPDATE on orders and direct INSERT on order_items", () => {
    expect(schemaSql).not.toMatch(/ON\s+public\.orders\s+FOR\s+(INSERT|UPDATE)/i);
    expect(schemaSql).not.toMatch(/ON\s+public\.order_items\s+FOR\s+(INSERT|UPDATE)/i);
    expect(schemaSql).not.toMatch(/ON\s+public\.user_borders\s+FOR\s+(INSERT|UPDATE|DELETE)/i);
    expect(schemaSql).not.toMatch(
      /ON\s+public\.inventory_transactions\s+FOR\s+(INSERT|UPDATE|DELETE)/i
    );
  });

  it("prevents manager self-escalation and owner tampering in business_memberships", () => {
    expect(schemaSql).toContain("CREATE TRIGGER trg_guard_business_membership_mutation");
    expect(schemaSql).toContain("CREATE POLICY \"Owners update non-owner memberships\"");
    expect(schemaSql).toContain(
      "CREATE POLICY \"Managers update barista and staff memberships\""
    );
    expect(schemaSql).toContain(
      "AND member_role IN ('barista', 'staff')\n    AND user_id <> auth.uid()"
    );
  });

  it("pins search_path on every SQL function and avoids GROUP BY with FOR UPDATE", () => {
    const fnCount = (schemaSql.match(/CREATE OR REPLACE FUNCTION\s+public\./gi) ?? []).length;
    const pinnedCount = (
      schemaSql.match(/SET search_path = pg_catalog, public, pg_temp/gi) ?? []
    ).length;

    expect(fnCount).toBeGreaterThan(0);
    expect(pinnedCount).toBe(fnCount);
    expect(schemaSql).not.toMatch(/GROUP BY[\s\S]{0,300}FOR UPDATE OF ing/i);
  });

  it("contains zero pre-registered or sample business inserts", () => {
    expect(schemaSql).not.toMatch(/INSERT INTO public\.businesses/i);
  });

  it("protects business-specific borders from becoming global and preserves permanent customer ownership", () => {
    expect(schemaSql).toContain(
      "business_id UUID REFERENCES public.businesses(id) ON DELETE RESTRICT ON UPDATE CASCADE"
    );
    expect(schemaSql).not.toMatch(
      /CREATE TABLE public\.profile_borders[\s\S]{0,300}business_id\s+UUID\s+REFERENCES\s+public\.businesses\(id\)\s+ON\s+DELETE\s+SET\s+NULL/i
    );
    expect(schemaSql).toContain(
      "RAISE EXCEPTION 'Unauthorized: profile border business_id scope is immutable';"
    );
    expect(schemaSql).toContain(
      "border_id UUID NOT NULL REFERENCES public.profile_borders(id) ON DELETE RESTRICT ON UPDATE CASCADE"
    );
    expect(schemaSql).toContain(
      "WHERE ub.border_id = profile_borders.id\n        AND ub.user_id = auth.uid()"
    );
  });

  it("prevents cancelling orders after inventory deduction and restricts transitions to authorized shop members", () => {
    expect(schemaSql).toContain(
      "v_actor_role := public.get_business_member_role(v_order.business_id);"
    );
    expect(schemaSql).toContain(
      "IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'manager', 'barista', 'staff') THEN"
    );
    expect(schemaSql).toContain(
      "IF p_new_status = 'Cancelled' AND v_order.inventory_deducted THEN"
    );
    expect(schemaSql).toContain(
      "ELSIF v_order.order_status = 'Preparing' AND p_new_status = 'Ready for Pickup' THEN"
    );
    expect(schemaSql).not.toMatch(
      /v_order\.order_status\s*=\s*'Preparing'\s+AND\s+p_new_status\s+IN\s*\(\s*'Ready for Pickup'\s*,\s*'Cancelled'\s*\)/i
    );
  });

  it("blocks profile account_type self-promotion, skips inventory_deducted without recipes, validates addons arrays, and restricts helper grants", () => {
    expect(schemaSql).toContain(
      "IF NEW.account_type IS DISTINCT FROM OLD.account_type THEN"
    );
    expect(schemaSql).toContain(
      "IF v_deducted_count > 0 THEN"
    );
    expect(schemaSql).toContain(
      "IF jsonb_typeof(v_item->'addons') <> 'array' THEN"
    );
    expect(schemaSql).toContain(
      "REVOKE ALL ON FUNCTION public.get_business_member_role(UUID) FROM PUBLIC, anon;"
    );
    expect(schemaSql).toContain(
      "REVOKE ALL ON FUNCTION public.is_business_member(UUID) FROM PUBLIC, anon;"
    );
    expect(schemaSql).toContain(
      "REVOKE ALL ON FUNCTION public.is_business_manager_or_owner(UUID) FROM PUBLIC, anon;"
    );
    expect(schemaSql).toContain(
      "REVOKE ALL ON FUNCTION public.is_business_owner(UUID) FROM PUBLIC, anon;"
    );
    expect(schemaSql).toContain(
      "REVOKE ALL ON FUNCTION public.close_business(UUID, TEXT) FROM PUBLIC, anon;"
    );
    expect(schemaSql).toContain(
      "REVOKE ALL ON FUNCTION public.request_business_ownership_transfer(UUID, UUID, TEXT, INTEGER) FROM PUBLIC, anon;"
    );
    expect(schemaSql).toContain(
      "REVOKE ALL ON FUNCTION public.respond_business_ownership_transfer(UUID, BOOLEAN) FROM PUBLIC, anon;"
    );
    expect(schemaSql).toContain(
      "REVOKE ALL ON FUNCTION public.cancel_business_ownership_transfer(UUID) FROM PUBLIC, anon;"
    );

    const serverTs = fs.readFileSync(
      path.join(rootDir, "src", "lib", "supabase", "server.ts"),
      "utf8"
    );
    const configTs = fs.readFileSync(
      path.join(rootDir, "src", "lib", "supabase", "config.ts"),
      "utf8"
    );
    expect(serverTs).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(configTs).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("validates recipes for inventory-tracked products, separates private storage, handles FOUND safely on invite accept, reports completed sales only, and releases cancelled promos", () => {
    expect(schemaSql).toContain("requires_inventory BOOLEAN NOT NULL DEFAULT TRUE");
    expect(schemaSql).toContain(
      'Cannot move order to Preparing: product "%" requires a complete active ingredient recipe before preparation'
    );
    expect(schemaSql).toContain("v_has_existing_membership := FOUND;");
    expect(schemaSql).toContain("v_reactivated := TRUE;");
    expect(schemaSql).toContain("'already_member', TRUE");
    expect(schemaSql).toContain("'role_preserved', v_role_preserved");
    expect(schemaSql).toContain("SET status = 'accepted',\n        accepted_by = v_user_id,\n        accepted_at = NOW()");
    expect(schemaSql).not.toContain("'reactivated', FOUND");

    expect(schemaSql).toContain(
      "COALESCE(SUM(o.total_amount) FILTER (WHERE o.order_status = 'Completed'), 0)::NUMERIC(10, 2) AS total_sales"
    );
    expect(schemaSql).toContain("active_pipeline_order_value");
    expect(schemaSql).toContain("WHERE o.order_status = 'Completed'");
    expect(schemaSql).toContain("AND pr.status = 'active'");
    expect(schemaSql).toContain("SET status = 'released',\n        released_at = NOW()");

    expect(storageSql).toContain("'sonatcoffee-media'");
    expect(storageSql).toContain("'sonatcoffee-private'");
    expect(storageSql).toContain("('avatars', 'onboarding-logos')");
    expect(storageSql).toContain("(storage.foldername(name))[1] = 'onboarding-docs'");
    expect(storageSql).not.toMatch(/is_platform_admin/i);
    expect(storageSql).not.toMatch(/CREATE POLICY\s+"Platform admins/i);
  });

  it("hardens storage policies against SVG XSS, shallow paths, and non-UUID folder cast errors", () => {
    expect(storageSql).not.toContain("image/svg+xml");
    expect(storageSql).toContain("ON storage.objects FOR ALL");
    expect(storageSql).toContain("array_length(storage.foldername(name), 1) >= 2");
    expect(storageSql).toContain(
      "~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'"
    );
  });

  it("enforces two-step ownership transfer, non-destructive permanent closure, and least-privilege grants", () => {
    const migrationSql = fs.readFileSync(
      path.join(
        rootDir,
        "supabase",
        "migrations",
        "20261208_business_retirement_transfer.sql"
      ),
      "utf8"
    );

    for (const sqlText of [schemaSql, migrationSql]) {
      expect(sqlText).toContain("CREATE OR REPLACE FUNCTION public.request_business_ownership_transfer");
      expect(sqlText).toContain("CREATE OR REPLACE FUNCTION public.respond_business_ownership_transfer");
      expect(sqlText).toContain("CREATE OR REPLACE FUNCTION public.cancel_business_ownership_transfer");
      expect(sqlText).toContain("CREATE OR REPLACE FUNCTION public.close_business");

      expect(sqlText).toContain("IF v_business.owner_id <> v_actor THEN");
      expect(sqlText).toContain("IF v_transfer.to_user_id <> v_actor THEN");
      expect(sqlText).toContain("IF NOT p_accept THEN");
      expect(sqlText).toContain("UPDATE public.businesses\n  SET owner_id = v_transfer.to_user_id");
      expect(sqlText).toContain("UPDATE public.business_memberships\n  SET member_role = 'staff',\n      is_active = FALSE");
      expect(sqlText).toContain("SET business_status = 'closed',\n      is_active = FALSE");
      expect(sqlText).toContain("AND o.order_status IN ('Pending', 'Accepted', 'Preparing', 'Ready for Pickup')");
      expect(sqlText).toMatch(
        /GRANT SELECT ON TABLE[\s\S]{0,400}?public\.business_ownership_transfers[\s\S]{0,40}?TO authenticated;/i
      );
      expect(sqlText).not.toMatch(/ON\s+public\.business_ownership_transfers\s+FOR\s+(INSERT|UPDATE|DELETE)/i);

      const fnCount = (sqlText.match(/CREATE OR REPLACE FUNCTION\s+public\./gi) ?? []).length;
      const pinnedCount = (
        sqlText.match(/SET search_path = pg_catalog, public, pg_temp/gi) ?? []
      ).length;
      expect(pinnedCount).toBe(fnCount);
    }

    expect(schemaSql).toContain("GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;");
    expect(schemaSql).toContain("REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;");
    expect(schemaSql).toContain("RAISE EXCEPTION 'Unauthorized: business owner membership cannot be deleted';");
  });

  it("enforces three-role isolation, instant active registration, and owner-only closure", () => {
    const activationMigrationSql = fs.readFileSync(
      path.join(
        rootDir,
        "supabase",
        "migrations",
        "20261208_instant_business_activation.sql"
      ),
      "utf8"
    );
    const removeAdminMigrationSql = fs.readFileSync(
      path.join(
        rootDir,
        "supabase",
        "migrations",
        "20261208_remove_platform_admin.sql"
      ),
      "utf8"
    );

    expect(schemaSql).toContain("business_status VARCHAR(20) NOT NULL DEFAULT 'approved'");
    expect(activationMigrationSql).toContain("ALTER COLUMN business_status SET DEFAULT 'approved'");

    // Confirm Platform Administrator role, helper function, and admin policies are absent
    // from schema.sql AND earlier incremental migrations
    expect(schemaSql).not.toMatch(/is_platform_admin|platform_role|platform_admin/i);
    expect(activationMigrationSql).not.toMatch(/is_platform_admin|platform_role|platform_admin|Platform Administrator/i);

    const retirementMigrationSql = fs.readFileSync(
      path.join(
        rootDir,
        "supabase",
        "migrations",
        "20261208_business_retirement_transfer.sql"
      ),
      "utf8"
    );
    expect(retirementMigrationSql).not.toMatch(/is_platform_admin|platform_role|platform_admin|Platform Administrator/i);

    expect(removeAdminMigrationSql).toContain("DROP FUNCTION IF EXISTS public.is_platform_admin();");
    expect(removeAdminMigrationSql).toContain("ALTER TABLE public.profiles DROP COLUMN IF EXISTS platform_role;");
    const policyStatements = removeAdminMigrationSql.match(/CREATE POLICY\s+[^;]+;/gi) ?? [];
    expect(policyStatements.length).toBeGreaterThan(0);
    for (const stmt of policyStatements) {
      expect(stmt).not.toMatch(/is_platform_admin|platform_admin/i);
    }

    // Legacy pending/rejected/suspended/closed handling must be present and non-destructive
    for (const sqlText of [activationMigrationSql, removeAdminMigrationSql]) {
      expect(sqlText).toContain("WHERE business_status = 'pending';");
      expect(sqlText).toContain("WHERE business_status IN ('rejected', 'suspended', 'closed')");
    }

    for (const sqlText of [schemaSql, retirementMigrationSql, activationMigrationSql, removeAdminMigrationSql]) {
      expect(sqlText).toContain("IF v_business.owner_id <> v_actor THEN");
      expect(sqlText).toContain("WHERE b.owner_id = v_business.owner_id");

      const fnCount = (sqlText.match(/CREATE OR REPLACE FUNCTION\s+public\./gi) ?? []).length;
      const pinnedCount = (
        sqlText.match(/SET search_path = pg_catalog, public, pg_temp/gi) ?? []
      ).length;
      expect(pinnedCount).toBe(fnCount);
    }

    for (const sqlText of [schemaSql, retirementMigrationSql, removeAdminMigrationSql]) {
      expect(sqlText).toContain(
        "RAISE EXCEPTION 'Unauthorized: business status and ownership cannot be modified directly';"
      );
      expect(sqlText).toContain(
        "RAISE EXCEPTION 'Unauthorized: restricted businesses cannot enable storefront visibility';"
      );
    }

    expect(schemaSql).toContain("CREATE POLICY \"Authenticated users can register a new active business\"");
    expect(schemaSql).toContain("AND business_status = 'approved'\n    AND is_active = TRUE\n    AND reviewed_by IS NULL");
    expect(schemaSql).toContain(
      "WHERE id = p_business_id\n    AND business_status = 'approved'\n    AND is_active = TRUE;"
    );

    expect(fs.existsSync(path.join(rootDir, "src", "app", "platform-admin"))).toBe(false);
    expect(fs.existsSync(path.join(rootDir, "src", "app", "api", "platform-admin"))).toBe(false);
    expect(fs.existsSync(path.join(rootDir, "src", "components", "platform-admin"))).toBe(false);
  });
});
