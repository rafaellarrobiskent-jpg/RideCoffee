# SonatCoffee Multi-Business Platform — Database Documentation

This document presents the complete database specification for **SonatCoffee** (Chapter 2 & Appendix A), covering all **23 normalized PostgreSQL tables** in Supabase, multi-business data isolation via composite foreign keys and Row Level Security (RLS), normalization proof (`UNF → 1NF → 2NF → 3NF`), complete Data Dictionary, and advanced SQL objects.

---

## 1. Crow's Foot Entity-Relationship Diagram (ERD)

> **Export Tip:** Paste [`docs/database/ERD.dbml`](./ERD.dbml) into [dbdiagram.io](https://dbdiagram.io/d) to export a print-ready 300 DPI PNG or SVG Crow's Foot ERD matching the live Supabase Schema Visualizer.

```mermaid
erDiagram
    profiles ||--o{ businesses : owns
    profiles ||--o{ business_memberships : joins
    profiles ||--o{ staff_invitations : sends
    profiles ||--o{ orders : places
    profiles ||--o{ user_borders : collects
    profiles o|--o| user_borders : equips

    businesses ||--o{ business_memberships : has_members
    businesses ||--o{ business_ownership_transfers : transfers
    businesses ||--o{ staff_invitations : issues
    businesses ||--o{ categories : organizes
    businesses ||--o{ products : sells
    businesses ||--o{ add_ons : offers
    businesses ||--o{ ingredients : stocks
    businesses ||--o{ events : hosts
    businesses ||--o{ promotions : runs
    businesses ||--o{ orders : receives
    businesses ||--o{ profile_borders : designs

    categories ||--o{ products : classifies
    events ||--o{ products : features
    events ||--o{ promotions : links
    events ||--o{ event_rewards : grants

    products ||--o{ product_sizes : has_sizes
    products ||--o{ product_add_ons : allows
    add_ons ||--o{ product_add_ons : attached_to
    products ||--o{ product_ingredients : consumes
    ingredients ||--o{ product_ingredients : used_in
    ingredients ||--o{ inventory_transactions : logs

    orders ||--o{ order_items : contains
    orders ||--o{ order_status_history : audits
    orders ||--o{ inventory_transactions : deducts
    orders ||--o{ promotion_redemptions : records
    promotions ||--o{ orders : discounts
    promotions ||--o{ promotion_redemptions : tracks

    product_sizes ||--o{ order_items : prices
    order_items ||--o{ order_item_addons : customized_with
    add_ons ||--o{ order_item_addons : applied_as

    profile_borders ||--o{ event_rewards : unlocks
    profile_borders ||--o{ user_borders : owned_as
    event_rewards ||--o{ user_borders : rewards
```

---

## 2. Multi-Business Database Architecture

Unlike single-tenant store templates, SonatCoffee enforces **strict multi-tenant isolation** across independent coffee businesses:

1. **Zero Pre-Seeded Businesses**: The database starts empty of registered coffee shops. Owners register accounts and onboard their own shops dynamically.
2. **Composite Foreign Keys (`(id, business_id)`)**: Every child entity (`products`, `categories`, `product_sizes`, `add_ons`, `ingredients`, `orders`, `order_items`, `promotions`, `events`, `event_rewards`) carries `business_id` and composite foreign keys referencing its parent `(parent_id, business_id)`. PostgreSQL itself rejects any cross-business product, category, ingredient, promotion, or order mismatch.
3. **Permanent Border Vault**: `user_borders` permanently tracks unlocked collectibles (`PRIMARY KEY (user_id, border_id)`) with `ON DELETE RESTRICT` on `profile_borders(id)` and a composite FK `(id, equipped_border_id) -> user_borders(user_id, border_id)` on `profiles`.

---

## 3. Normalization Proof (`UNF → 1NF → 2NF → 3NF`)

### Transactional Dataset: Multi-Shop Pickup Order Sheet

#### Unnormalized Form (UNF)
`ShopOrderSheet(order_number, created_at, business_id, business_name, business_slug, business_address, customer_id, customer_name, customer_phone, promo_id, promo_name, [items: product_id, product_name, category_name, size_name, unit_price, sugar_level, ice_level, qty, addons_csv, addon_prices_csv], subtotal, discount_amount, total_amount)`

- **Anomalies**: Repeating groups of items inside each order row, multi-valued comma-separated add-ons (`addons_csv`), and duplicated shop/customer/category details across orders.

#### First Normal Form (1NF)
- Eliminate repeating groups and split CSV fields into atomic rows with explicit primary keys:
  - `Orders_1NF(order_id [PK], order_number, business_id, business_name, business_address, customer_id, customer_name, promotion_id, promo_name, subtotal, discount_amount, total_amount)`
  - `OrderItems_1NF(order_item_id [PK], order_id [FK], business_id, product_id, product_name, category_id, category_name, product_size_id, size_name, unit_price, sugar_level, ice_level, quantity)`
  - `OrderItemAddons_1NF(order_item_addon_id [PK], order_item_id [FK], business_id, add_on_id, add_on_name, additional_price, quantity)`

#### Second Normal Form (2NF)
- Remove partial functional dependencies from composite keys:
  - In `product_add_ons(product_id, add_on_id)`, `additional_price` depends on the full key `(product_id, add_on_id)` while `add_on.name` depends only on `add_on_id` → stored in `add_ons`.
  - In `product_ingredients(product_id, ingredient_id)`, `quantity_required` depends on `(product_id, ingredient_id)` while `ingredient.name`, `unit`, and `current_stock` depend only on `ingredient_id` → stored in `ingredients`.
  - In `user_borders(user_id, border_id)`, `earned_at` and `event_reward_id` depend on `(user_id, border_id)` while border design fields live in `profile_borders`.

#### Third Normal Form (3NF)
- Remove transitive dependencies:
  - `business_name`, `business_slug`, `business_address` depend on `business_id` (not `order_id`) → stored in `businesses`.
  - `customer_name`, `customer_phone` depend on `customer_id` (not `order_id`) → stored in `profiles`.
  - `category_name` depends on `category_id` (not `order_item_id`) → stored in `categories`.
  - `promo_name` depends on `promotion_id` → stored in `promotions`.
  - **Historical Snapshot Justification**: `order_items.product_name_snapshot`, `size_name_snapshot`, `unit_price`, and `order_item_addons.add_on_name_snapshot`, `additional_price` capture point-in-time purchase facts so future shop price changes never alter completed accounting totals.

---

## 4. Complete Data Dictionary (All 22 Tables)

### 1. `profiles`
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | `PK`, `FK -> auth.users(id) ON DELETE CASCADE` | User ID |
| `full_name` | `VARCHAR(100)` | `NOT NULL` | Display name |
| `email` | `VARCHAR(255)` | `UNIQUE` | Account email |
| `phone_number` | `VARCHAR(20)` | `NULL` | Contact number |
| `avatar_url` | `TEXT` | `NULL` | Profile photo URL |
| `account_type` | `VARCHAR(20)` | `NOT NULL`, `CHECK ('customer','business_owner')` | Signup intent / active owner state |
| `equipped_border_id` | `UUID` | `Composite FK (id, equipped_border_id) -> user_borders(user_id, border_id)` | Currently equipped owned border |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | Update timestamp |

### 2. `businesses`
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | `PK` | Business tenant ID |
| `owner_id` | `UUID` | `NOT NULL`, `FK -> profiles(id) ON DELETE RESTRICT` | Founding business owner |
| `name` | `VARCHAR(120)` | `NOT NULL` | Shop display name |
| `slug` | `VARCHAR(120)` | `UNIQUE`, `NOT NULL`, lowercase slug regex | Public storefront URL slug |
| `description` | `TEXT` | `NULL` | Shop story & specialty |
| `business_type` | `VARCHAR(60)` | `NOT NULL` | Roastery, Kiosk, Cafe, etc. |
| `logo_url` | `TEXT` | `NULL` | Shop logo image URL |
| `address` | `TEXT` | `NOT NULL` | Physical pickup address |
| `contact_number` | `VARCHAR(30)` | `NOT NULL` | Business phone |
| `email` | `VARCHAR(255)` | `NOT NULL` | Business contact email |
| `operating_hours` | `VARCHAR(150)` | `NOT NULL` | Store opening hours |
| `business_status` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'approved'`, `CHECK ('pending','approved','rejected','suspended','closed')` | Storefront lifecycle status (new shops start `'approved'`) |
| `rejection_reason` | `TEXT` | `NULL` | Historical status note (read-only archive field) |
| `reviewed_by` | `UUID` | `NULL`, `FK -> profiles(id)` | Legacy historical review reference |
| `reviewed_at` | `TIMESTAMPTZ` | `NULL` | Legacy review timestamp |
| `is_active` | `BOOLEAN` | `NOT NULL`, `DEFAULT TRUE` | Owner visibility toggle |
| `closed_at` | `TIMESTAMPTZ` | `NULL` | Permanent closure timestamp |
| `closed_by` | `UUID` | `NULL`, `FK -> profiles(id)` | Owner who finalized closure |
| `closure_reason` | `TEXT` | `NULL` | Optional closure audit note |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | Audit timestamps |

### 3. `business_memberships` *(M:N: `profiles` ↔ `businesses`)*
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | `PK` | Membership ID |
| `business_id` | `UUID` | `NOT NULL`, `FK -> businesses(id) ON DELETE CASCADE`, `UNIQUE(business_id, user_id)` | Business workspace |
| `user_id` | `UUID` | `NOT NULL`, `FK -> profiles(id) ON DELETE CASCADE` | Member account |
| `member_role` | `VARCHAR(20)` | `NOT NULL`, `CHECK ('owner','manager','barista','staff')` | Scoped business role |
| `is_active` | `BOOLEAN` | `NOT NULL`, `DEFAULT TRUE` | Active access flag |
| `invited_by` | `UUID` | `NULL`, `FK -> profiles(id)` | Inviting owner/manager |
| `joined_at` | `TIMESTAMPTZ` | `NOT NULL` | Membership activation date |

### 4. `staff_invitations`
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | `PK` | Invitation ID |
| `business_id` | `UUID` | `NOT NULL`, `FK -> businesses(id) ON DELETE CASCADE` | Target business |
| `invited_email` | `VARCHAR(255)` | `NOT NULL` | Verified email required to accept |
| `invited_role` | `VARCHAR(20)` | `NOT NULL`, `CHECK ('manager','barista','staff')` | Role granted upon acceptance |
| `token_hash` | `TEXT` | `UNIQUE`, `NOT NULL` | SHA-256 hash of one-time secret token |
| `status` | `VARCHAR(20)` | `NOT NULL`, `CHECK ('pending','accepted','revoked','expired')` | Lifecycle state |
| `invited_by` | `UUID` | `NOT NULL`, `FK -> profiles(id)` | Inviter user ID |
| `accepted_by` | `UUID` | `NULL`, `FK -> profiles(id)` | Accepting user ID |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | Token expiration timestamp |
| `created_at` / `accepted_at` | `TIMESTAMPTZ` | `created_at NOT NULL` | Timestamps |

### 5–23. Catalog, Orders, Inventory, Events, Rewards & Lifecycle Audit Tables
All catalog (`categories`, `products`, `product_sizes`, `add_ons`, `product_add_ons`), ordering (`orders`, `order_items`, `order_item_addons`, `order_status_history`), inventory (`ingredients`, `product_ingredients`, `inventory_transactions`), promotion (`events`, `promotions`, `promotion_redemptions`), reward (`profile_borders`, `event_rewards`, `user_borders`), and lifecycle audit (`business_ownership_transfers`) tables carry explicit `business_id` foreign keys and least-privilege RLS/GRANT rules as defined in [`supabase/schema.sql`](../../supabase/schema.sql) and [`supabase/migrations/20261208_business_retirement_transfer.sql`](../../supabase/migrations/20261208_business_retirement_transfer.sql).

---

## 5. Many-to-Many Junction Tables

1. **`business_memberships`**: Resolves `profiles` ↔ `businesses` so one user can own or work at multiple shops with per-business roles.
2. **`product_add_ons`**: Resolves `products` ↔ `add_ons` per business with `additional_price`.
3. **`product_ingredients`**: Resolves `products` ↔ `ingredients` per business with `quantity_required`.
4. **`order_items`**: Resolves `orders` ↔ `product_sizes` with price/name snapshots and drink customization attributes.
5. **`event_rewards`**: Resolves `events` ↔ `profile_borders` with `required_completed_orders`.
6. **`user_borders`**: Resolves `profiles` ↔ `profile_borders` to guarantee permanent collectible ownership.

---

## 6. Row Level Security (RLS) & Security Design

RLS is enabled on all **23 tables**, with public storefront `SELECT` policies scoped `TO anon, authenticated` (evaluating only `is_business_publicly_visible`), private/authenticated policies scoped `TO authenticated`, and explicit PostgreSQL `GRANT` rules matching least-privilege table/view operations, backed by non-recursive `SECURITY DEFINER` helper functions (`SET search_path = pg_catalog, public, pg_temp`):
- `is_business_publicly_visible(p_business_id)` *(callable by `anon, authenticated`)*
- `get_business_member_role(p_business_id)`, `is_business_member(p_business_id)`, `is_business_manager_or_owner(p_business_id)`, `is_business_owner(p_business_id)`, `is_business_open_for_management(p_business_id)` *(explicitly revoked from `PUBLIC` and `anon`; granted only to `authenticated`)*

### Hardened Mutation & Privilege Boundaries
- **Orders & Checkout Integrity (`orders`, `order_items`, `order_item_addons`, `order_status_history`, `promotion_redemptions`)**: Direct client `INSERT`/`UPDATE`/`DELETE` policies are intentionally omitted. Customers must check out via `place_customer_order(...)` (server-verified prices, active categories, strict JSON item/integer/`addons` array validation, active business approval, and promotion limits), and authorized active shop members (`owner`, `manager`, `barista`, `staff`) must advance orders via `transition_order_status(...)` (sequential workflow, atomic inventory deduction at `Preparing` only when valid recipe ingredients exist, cancellation blocked once preparation/deduction starts, and reward evaluation at `Completed`).
- **Ownership & Role Escalation Prevention (`business_memberships`, `staff_invitations`, `businesses`, `profiles`)**:
  - `trg_guard_profile_privilege_update` blocks client modifications to `profiles.account_type`, `id`, and `email`; `/api/profile` omits `account_type`, and `handle_new_business_membership()` synchronizes `account_type = 'business_owner'` atomically when a real business record is created.
  - `trg_guard_business_status_update` blocks direct client modifications to `id`, `business_status`, legacy moderation metadata, and `owner_id`, blocks direct tampering with `closed` / `closed_at` / `closed_by` / `closure_reason` outside lifecycle RPCs, allows owners to toggle `is_active` to pause or reopen their storefront, and permanently locks `closed` businesses from further modification.
  - **Business Lifecycle, Instant Activation, Ownership Transfer & Retirement (`businesses`, `business_ownership_transfers`, `request_business_ownership_transfer`, `respond_business_ownership_transfer`, `cancel_business_ownership_transfer`, `close_business`)**: Newly registered coffee businesses start immediately as `business_status = 'approved'` and `is_active = TRUE` (`trg_guard_business_status_update` prevents owners from modifying `business_status` or `owner_id` directly). Direct `INSERT`/`UPDATE`/`DELETE` on `business_ownership_transfers` are omitted. Owners can transfer ownership only to an existing active member, and ownership updates only after explicit acceptance by that recipient (`to_user_id`), preserving all historical records, staff, and customer data while syncing `profiles.account_type` cleanly across single- or multi-business ownership. Permanent closure (`close_business`, runnable solely by the verified business owner when zero active pickup orders remain) revokes pending staff invites/transfers, deactivates staff access (`is_active = FALSE`), blocks new orders (`place_customer_order`) and closed-shop mutations (`is_business_open_for_management`), and preserves the retiring owner's Auth user, personal profile, customer order history, collected borders, and unrelated business memberships.
  - `trg_guard_business_membership_mutation` + split RLS policies prevent managers from editing themselves or `'manager'`/`'owner'` rows, prevent promoting anyone to `'manager'` or `'owner'`, and block direct ownership changes.
  - `trg_guard_staff_invitation_update` restricts client invitation updates strictly to `pending -> revoked` transitions (`manager` invites restricted to owners only), and `accept_staff_invitation` prevents owner role overwrite on self-invite.
- **Inventory Ledger Integrity (`ingredients`, `inventory_transactions`)**: `trg_guard_ingredient_mutation` prohibits direct updates to `ingredients.current_stock` outside `record_inventory_transaction(...)` or `deduct_inventory_for_order(...)`, while `trg_log_initial_ingredient_stock` logs initial stock automatically into the append-only ledger. `chk_orders_inventory_deducted_pair` ensures `inventory_deducted = TRUE` only occurs with valid deducted recipes.
- **Permanent Collectible Border Validation (`user_borders`, `profiles`, `profile_borders`, `event_rewards`)**: `user_borders` permits `SELECT` only (unlocked exclusively by `evaluate_customer_event_rewards`), `user_borders.border_id` uses `ON DELETE RESTRICT`, `profile_borders.business_id` uses `ON DELETE RESTRICT` with unconditional immutability via `trg_guard_profile_border_mutation` (preventing business borders from ever converting into global borders; businesses and owned borders retire via `is_active = FALSE`), `profile_borders` `SELECT` RLS preserves read visibility for permanently owned `user_borders` even after border deactivation, and `fk_profiles_equipped_owned_border` enforces immediate database-level ownership on `equipped_border_id`.

---

## 7. Advanced SQL Objects

1. **`handle_new_user()` (`on_auth_user_created`)**: Syncs email/password & Google OAuth signups into `profiles`, preserving existing profile info on identity link and initializing `account_type` safely (`'customer'` or `'business_owner'`).
2. **`handle_new_business_membership()`**: Automatically creates an active `'owner'` membership in `business_memberships` and promotes `profiles.account_type = 'business_owner'` whenever a business is created.
3. **`business_sales_summary` & `business_best_selling_products` Views**: `WITH (security_invoker = true)` views (`REVOKE ALL FROM PUBLIC, anon; GRANT SELECT TO authenticated;`) scoped by `is_business_member(business_id)`. Completed orders (`order_status = 'Completed'`) drive realized sales (`total_sales`, `todays_sales`, `units_sold`, `product_revenue`), while ongoing orders (`Pending`, `Accepted`, `Preparing`, `Ready for Pickup`) are separated into `active_pipeline_order_value` and `todays_pipeline_order_value` alongside per-status order counts.
4. **`accept_staff_invitation(p_token_hash)`**: Captures `v_has_existing_membership := FOUND` immediately after checking `business_memberships` and manages explicit `v_role_preserved` / `v_reactivated` booleans. Active memberships preserve their existing role without downgrade/overwrite while marking the consumed invitation `accepted` (`accepted_by`, `accepted_at`); inactive memberships reactivate only when roles match without silently altering/demoting the prior role; and new staff are inserted cleanly.
5. **`place_customer_order(...)`**: Enforces single-business order scope, verifies approved active business and active product categories, strictly validates JSON item objects, integer quantities, and `addons` arrays, computes server prices/add-ons, checks active non-cancelled promotion redemptions (`status = 'active'`) against `usage_limit`, and inserts order snapshots atomically.
6. **`transition_order_status(...)` + `deduct_inventory_for_order(...)` + `evaluate_customer_event_rewards(...)`**: Verifies active authorized business membership (`owner`, `manager`, `barista`, `staff`) via `get_business_member_role`, permits cancellation only prior to preparation (`Pending` or `Accepted`), releases any active `promotion_redemptions` slot (`status = 'released'`, `released_at = NOW()`) when cancelled, blocks cancellation after `Preparing` / `inventory_deducted = TRUE`, enforces complete active recipes for every product with `requires_inventory = TRUE` before deducting stock once atomically, marks cash-on-pickup paid at `Completed`, and unlocks qualifying permanent borders.
7. **`record_inventory_transaction(...)` + `trg_log_initial_ingredient_stock`**: Atomically updates `ingredients.current_stock` and maintains the append-only `inventory_transactions` ledger for owners/managers.
8. **Storage Bucket Separation (`supabase/storage.sql`)**:
   - **`sonatcoffee-media` (Public Bucket — 5 MB, `image/png`, `image/jpeg`, `image/webp`)**: Intended solely for public storefront and profile display assets:
     - `avatars/<uid>/*`: Authenticated users manage only their own profile avatars.
     - `onboarding-logos/<uid>/*`: Authenticated founders upload only their public shop logo prior to receiving a `business_id`.
     - `businesses/<business_id>/*`: Owners and managers (regex UUID guarded) manage their shop logos, drink images, event banners, and shop border artwork.
   - **`sonatcoffee-private` (Private Bucket — 5 MB, `image/png`, `image/jpeg`, `image/webp`, `application/pdf`)**: No anonymous/public access. Stores private owner verification or compliance onboarding files under `onboarding-docs/<uid>/*`, readable/writable only by the owning user (`auth.uid()::TEXT`).
