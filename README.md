
# RideCoffee — Multi-Business Coffee Shop Ordering & Management Platform

**RideCoffee** is a full-stack, multi-business coffee ordering and shop management platform built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS v4**, and **Supabase (PostgreSQL + Auth + Storage + Row Level Security)**.

Independent coffee shop owners can register their own coffee businesses, upload their logo, create menus, invite staff via secure token-hashed invitations, track ingredient inventory, manage pickup orders, publish events and promotions, and award permanent collectible profile borders to customers.

> **Clean Starting State Guarantee:** By design, this platform ships with **zero pre-registered or sample coffee businesses**, zero sample business owners, and zero fictional staff/menu rows. Real users register and populate businesses dynamically through the app.

---

## Key Capabilities by Role

### 1. Customer Portal (`/`, `/businesses`, `/businesses/[slug]`, `/cart`, `/checkout`, `/account/*`)

- **Coffee Business Directory (`/businesses`):** Discover approved, active coffee shops with live search and business-type filters.
- **Business Storefronts (`/businesses/[slug]`):** Browse each shop's menu by category, view drink customizations (size, sugar level, ice/temperature, allowed add-ons), and inspect active promotions and published events.
- **Single-Business Cart & Cash Pickup Checkout (`/cart`, `/checkout`):** Enforces one coffee business per order (with an explicit confirmation prompt before switching stores), validates active promotions, and submits server-validated **Cash upon Pickup** orders.
- **Live Order Tracking (`/account/orders/[id]`):** Tracks pickup progress across `Pending` → `Accepted` → `Preparing` → `Ready for Pickup` → `Completed` (or `Cancelled`) with an immutable `order_status_history` audit trail.
- **Profile & Permanent Collectible Borders (`/account/profile`, `/account/rewards`):** Upload profile avatars, collect permanent event reward borders unlocked by completed orders, and equip any owned border.
- **Unified Account Capability:** Any authenticated account using Email/Password or Google sign-in works as a Customer and can also create/manage independent coffee businesses or accept staff invitations without duplicate accounts.

### 2. Business Owner Portal (`/owner`, `/owner/onboarding`, `/owner/[businessId]/*`)

- **Multi-Business Workspaces:** Register one or more coffee businesses (activated immediately as `approved` and `is_active = TRUE`) with logo upload, hours, address, and contact details, plus ownership transfer and non-destructive closure.
- **Catalog & Recipes:** Create business-scoped Categories, Add-Ons, Products (sizes, prices, featured flags, allowed add-ons, and ingredient recipes).
- **Ingredient Inventory & Ledger:** Track raw ingredients, low-stock reorder thresholds, manual `stock_in` / `adjustment` entries, and atomic automatic stock deduction when orders enter `Preparing`.
- **Secure Invitation-Based Staff Management (`/owner/[businessId]/staff`):**
  - Generates a cryptographic one-time invitation token (`randomBytes`), stores only its **SHA-256 hash** (`staff_invitations.token_hash`), enforces expiration (`expires_at`), supports revocation, and requires the accepting user's verified email to match `invited_email`.
  - Manage existing staff roles (`manager`, `barista`, `staff`) and active memberships.
- **Events, Promotions & Collectible Borders:** Publish business events, manage percentage/fixed discounts, issue business-scoped profile borders, and link border unlock milestones.
- **Sales Reports & CSV Export:** Business-isolated KPIs (`business_sales_summary` & `business_best_selling_products` SQL views) and downloadable order CSV exports.

### 3. Staff Workspace (`/staff`, `/staff/[businessId]/*`)

- **Assigned Shop Queue:** Access only businesses where the user holds an active `business_memberships` record.
- **Order Processing:** Advance incoming pickup orders sequentially via `transition_order_status` (`Pending` → `Accepted` → `Preparing` → `Ready for Pickup` → `Completed`; cancellations restricted to pre-preparation `Pending` / `Accepted` states), with atomic recipe ingredient verification/deduction on `Preparing` and reward evaluation on `Completed`.

---

## Technology Stack

- **Frontend:** Next.js 16 (App Router + Turbopack), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Server / API Layer:** Next.js Route Handlers (`src/app/api/**`), Zod validation, `@supabase/ssr`, Node `crypto` SHA-256 token hashing
- **Database, Auth & Storage:** Supabase PostgreSQL (23 normalized 3NF tables, RLS policies, privilege escalation guards, SQL Views, Triggers, and transactional RPC functions)
- **Testing & Deployment:** Vitest (`src/lib/__tests__/**`), GitHub, Vercel

---

## Database Architecture Summary

- **Schema:** [`supabase/schema.sql`](./supabase/schema.sql) defines **23 normalized 3NF tables** (`profiles`, `businesses`, `business_memberships`, `business_ownership_transfers`, `staff_invitations`, `categories`, `products`, `product_sizes`, `add_ons`, `product_add_ons`, `orders`, `order_items`, `order_item_addons`, `order_status_history`, `ingredients`, `product_ingredients`, `inventory_transactions`, `events`, `promotions`, `promotion_redemptions`, `profile_borders`, `event_rewards`, `user_borders`), with incremental migrations in `supabase/migrations/`.
- **Multi-Tenant Integrity:** Composite `(id, business_id)` foreign keys prevent cross-business data mixing across products, categories, add-ons, ingredients, orders, events, and promotions; `fk_profiles_equipped_owned_border` enforces that users can only equip borders they permanently own in `user_borders`.
- **Row Level Security:** Enabled on all 23 tables using `SECURITY DEFINER` helpers (`get_business_member_role()`, `is_business_member()`, `is_business_manager_or_owner()`, `is_business_owner()`, `is_business_publicly_visible()`, `is_business_open_for_management()`) plus update triggers blocking self-escalation of `profiles.account_type` or `businesses.business_status` / `owner_id`.
- **Documentation:** Full ERD (`ERD.dbml`), normalization proof (`UNF -> 1NF -> 2NF -> 3NF`), Data Dictionary, RLS reference, and SQL object guide live in [`docs/database/DATABASE_DOCUMENTATION.md`](./docs/database/DATABASE_DOCUMENTATION.md) and [`docs/database/ERD.dbml`](./docs/database/ERD.dbml).

---

## Local Setup Guide

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Supabase Database & Storage

1. Create a project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Run [`supabase/storage.sql`](./supabase/storage.sql) to provision the storage buckets and scoped RLS policies.

The existing `sonatcoffee-media` storage bucket is retained as a legacy technical name.

### 3. Configure Environment Variables

Copy [`.env.example`](./.env.example) to `.env.local` and paste your project keys from **Supabase Dashboard -> Project Settings -> API**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-publishable-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> Never commit `.env.local` or secrets to Git (`.gitignore` already excludes `.env*` while keeping `.env.example`).

*Note: RideCoffee supports three user roles: **Customer**, **Business Owner**, and shop-scoped **Staff**. Business Owners register via `/register` or `/owner/onboarding` using any existing account, and new coffee businesses activate immediately with `business_status = 'approved'` and `is_active = TRUE` — no manual approval step required.*

### 4. Google OAuth Setup

1. In **Supabase Dashboard -> Authentication -> Providers**, enable Google.
2. Create a Google Cloud OAuth Client ID and secret and enter them in Supabase.
3. Under **Authentication -> URL Configuration**, add `http://localhost:3000/auth/callback` to **Redirect URLs**.
4. After deployment, add your actual Vercel production callback URL.

### 5. Verify & Run Locally

```bash
npm run typecheck
npm test
npm run lint
npm run build
npm run dev
```

---

## Vercel Deployment Guide

1. Push this repository to GitHub (verify `.env.local` is not tracked).
2. Import the repository at [vercel.com](https://vercel.com).
3. Add **Environment Variables** in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_APP_URL` (use your actual Vercel app URL)
4. Deploy and update **Supabase Dashboard -> Authentication -> URL Configuration**:
   - **Site URL**: your actual Vercel app URL
   - **Redirect URLs**: your actual Vercel callback URL

---

## Project Purpose

RideCoffee aims to provide a centralized online platform where independent coffee businesses can establish their digital storefronts, manage their operations, and serve customers through a convenient pickup ordering system.

The platform combines multi-business management, customer ordering, inventory tracking, staff coordination, promotions, and collectible profile rewards into one web application.
