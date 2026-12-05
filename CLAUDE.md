# CLAUDE.md — Baiki POS End-to-End Build Blueprint

> **Purpose:** Master execution specification for **Claude Code** (and `.claude/agents/*`) to build **Baiki POS** for **AfixGadget** from scratch (`Phase 0`) to production cutover (`Phase 5`).
> **Execution Rule:** Execute strictly phase-by-phase (`0A → 0B → 0C → 1A → ... → 5D`). Build the backend API, shared schemas, and Eden Treaty types **first** (`Phases 0–4`). When starting the frontend (`Phase 5`), build **the shadcn/ui design system and small atomic primitives in `packages/ui` first** (`Phase 5A-Pre`, spec in `docs/design-system.md`) before assembling pages—**do not** copy-paste monolithic 50KB JSX files from the legacy Next.js repo. Never advance to the next sub-phase until all **Done Criteria** and verification gates (`bun run typecheck`, `bun run lint`, `bun test`) pass with zero errors.

## Automated Phase Execution Protocol

When the user says **"Run Phase <X>"** or **"Run next phase"** (check `PROGRESS.md` for the next unchecked phase), execute the matching subagent pipeline **strictly sequentially** (never in parallel) and stop once `progress-tracker` finishes:

- **Architecture-Gated Phases (`0A`, `0B`, `1A`, `1B`, `1C`, `3B`, `4B`, `4C`, `5A.3`, `5B`):**
  `architect` → `builder` → `schema-test-runner` → `git-committer` → `progress-tracker`

- **Direct Implementation Phases (`0C`, `2A`, `2B`, `3A`, `4A`, `5A-Pre`, `5A`, `5A.1`, `5A.2`, `5C`, `5D`):**
  `builder` → `schema-test-runner` → `git-committer` → `progress-tracker`

Do not execute implementation, testing, git commits, or progress updates directly in the main session—always delegate each step to its designated subagent.

---

## 1. Subagent Orchestration & Quota Discipline (`.claude/agents/`)

Three specialized subagents are configured under `.claude/agents/`. Invoke them **sequentially** (never in parallel) and run `/clear` in the parent session after each completed sub-phase:

1. **`architect` (`opus`, read-only):** Invoke **only** before complex architectural milestones (`Phase 0A/0B` schema & workspace lock, `Phase 1` dual-layer auth & PIN guards, `Phase 3B` atomic `applyStockMovement`, and `Phase 4B/4C` POS checkout, voids & offline sync).
2. **`builder` (`sonnet`, read/write):** Primary implementation engineer for `apps/*`, `packages/*`, atomic UI primitives, and integration test files (`*.test.ts`).
3. **`schema-test-runner` (`haiku`, fast runner):** Runs `drizzle-kit generate/migrate`, maintains idempotent `packages/db/src/seed.ts`, and executes `bun run typecheck`, `bun run lint`, and `bun test`.

---

## 2. Legacy Reference Repository (`../afixgadget-baiki/`) — Selective Extraction Only

The previous Next.js App Router repository (`../afixgadget-baiki/`) contains oversized monolithic workbench files (`50KB+`). **Do NOT copy-paste whole pages or monolithic workbenches** from it. Only extract domain specifications and isolated logic:

- **Domain & Business Specs (Read-Only Reference):** `docs/baiki-pos-requirements.md`, `docs/workflow.md`, `docs/database.md`
- **Seed Data Reference:** `db/seed.ts` (adapt to the 21-table single-tenant multi-branch schema in `packages/db`)
- **Safe to Extract & Clean Up:**
  - `modules/shared/language.tsx` (EN / BM translation keys—extract dictionary keys into `packages/shared`, keep types strict)
  - `modules/repair/components/signature-pad.tsx` (isolated HTML5 `<canvas>` drawing logic for `packages/ui/src/signature-pad.tsx`)

---

## 3. System Context & Non-Negotiable Invariants

- **Client & Domain:** Single-tenant, multi-branch smartphone repair intake, POS, serialized IMEI inventory, and public repair tracking system exclusively for **AfixGadget** (**4 branches across Terengganu**, currency `MYR`). Replaces Deepsky POS to eliminate stock-tally drift and enable real-time cross-branch stock visibility.
- **Architectural Invariants (DO NOT VIOLATE):**
  1. **Single-Tenant, Multi-Branch Partitioning:** Only **one** `shop_settings` row exists. Never add `tenant_id` or `shop_id` columns. Operational tables (`outlet_stock`, `stock_movements`, `repair_tickets`, `sales`, `users.outlet_id`) partition data by `outlet_id`.
  2. **Taxonomy vs. Catalog Separation:** `categories`, `category_scopes`, `brands`, and `models` are purely visual device-picker entities (`zero` price or stock columns). Sellable products, spare parts, and labor services live in `catalog_items` (`RETAIL | PART | SERVICE`) so customer repair devices never collide with inventory.
  3. **Atomic Stock & Money Mutations:** Every `STOCK_IN`, `SALE`, `REPAIR_PART`, `TRANSFER`, and `ADJUSTMENT` **must** execute through a single shared `applyStockMovement(tx, ...)` helper inside `db.transaction()`, updating `outlet_stock` (and `serialized_units.status` when serialized) while inserting an immutable `stock_movements` audit record. Never permit negative `outlet_stock` without an explicit owner-level override.
  4. **Integer `sen` Money, UUIDv7 Keys & Frozen Snapshots:**
     - Store all MYR monetary amounts as **integer `sen`** (`integer` column, e.g., `15000` = `RM 150.00`). Never use floating-point math.
     - Generate all primary keys via **`Bun.randomUUIDv7()`** (time-sortable UUIDv7).
     - Store all timestamps as UTC `timestamp(..., { withTimezone: true })`.
     - Freeze `unit_price_sen` onto `sale_items` and `repair_ticket_items`, and freeze `shop_settings.tnc_content` onto `repair_tickets.tnc_snapshot` alongside `customer_signature` and `signed_at` at intake.
  5. **Dual-Layer Branch & Staff Auth (Argon2id PIN):** Terminals bind to a branch via Better Auth (`OWNER`, `OUTLET_MANAGER`, `TECHNICIAN`, `FRONTDESK`), while floor operators switch shifts in `<2s` via a 4-digit **Argon2id** PIN (`Bun.password.hash(pin)`). Every mutation records both `outletId` and `staffId`.
  6. **End-to-End Type Safety (`zod/v4` + Eden Treaty):** Validate all inputs/outputs with `zod/v4` in `packages/shared`. `apps/api` exports `export type App = typeof app` with zero `any` leaks, consumed via `packages/api-client` (`@elysiajs/eden`).
  7. **Single Design System (shadcn/ui + AfixGadget Theme):** All UI uses shadcn/ui on Tailwind CSS v4 with the AfixGadget "industrial workshop" theme defined once in `packages/ui/src/styles/globals.css`. **`docs/design-system.md` is the binding spec.** Square corners, `#FFD100` accent, Outfit + Fira Code (self-hosted), dark-first counter. Use only semantic tokens (`bg-primary`, `bg-field`, `text-muted-foreground`, …). Never use raw hex values or Tailwind palette colours in `apps/*`, and never hand-roll `<button>`/`<input>`/`<select>`; import from `@baiki/ui`.
     - **One control height:** every Input, Select trigger, Combobox, Button, Toggle and search box is `h-(--control-h)` (48px). The only exceptions are one `xl` (56px) primary CTA per screen and PinPad keys (≥ 64px). No `sm`/`xs` sizes.
     - **One field surface:** every input, textarea, select trigger and combobox uses the shared `fieldVariants` (`bg-field`, `border-input`, `px-4`, `text-base`, yellow focus ring). There are no per-component background overrides, and autofill must not repaint fields.
  8. **Modular Frontend Architecture & Strict TS:**
     - Keep every React component **small and focused** (`< 200 lines` per file).
     - All `tsconfig.json` files enforce `"strict": true` and `"strictNullChecks": true`.
     - In TanStack Router (`src/routes/*.tsx`), export **only** `Route`; place page/layout components in `src/pages/` and `src/components/`.
     - Zero Next.js imports (`next/link`, `next/navigation`, `next/image`, `"use client"`).
  9. **No WhatsApp Business API / Job Queues in V1:** Customers scan an 80mm receipt QR (`/r/$trackingToken`) with zero login. Counter handoff uses a manual `wa.me` deep link + QR code modal pointing to `/t/$techToken`.
  10. **UPPER_SNAKE_CASE Enums (No Exceptions):** Every enum value — roles, statuses, types, scopes, stages, payment methods, currencies, reference types — is an `UPPER_SNAKE_CASE` string literal, in `packages/shared/src/enums.ts`, Postgres `pgEnum`s, seeds, tests, raw SQL, and API payloads. Example: `export const USER_ROLES = ["OWNER", "OUTLET_MANAGER", "FRONTDESK", "TECHNICIAN"] as const;`. Never hard-code a lowercase enum value; import from `@baiki/shared`. Changing enum values requires a Drizzle migration (`ALTER TYPE ... RENAME VALUE`).
  11. **Touch-Friendly & Offline-First Counter:** Counters run on PCs, iPads/tablets and phones.
      - **Touch:** hit targets ≥ 48×48px with ≥ 8px gaps. Inputs are ≥ 16px with the correct `inputMode`. Use `touch-action: manipulation` and never hover-only affordances. Prefer large `SelectableTile` pickers over small radios. Dialogs are full-screen sheets on phones (< 768px), and layouts are responsive (full sidebar ≥ 1280px, icon rail on tablets, drawer on phones). Keyboard parity (`[0-9]`, `[BACKSPACE]`, `[ESC]`, barcode wedge) stays for PC counters.
      - **Offline:** `apps/counter` is a PWA (`vite-plugin-pwa`, precached shell + fonts). Dexie mirrors catalog/taxonomy/outlets/shop settings/staff for cache-first reads. Intake and checkout go through a Dexie outbox keyed by `clientMutationId`, with visible `QUEUED/SYNCING/SYNCED/FAILED` states and a header `ConnectionIndicator`. Server-only actions (PIN unlock, manager PIN, voids, cross-branch stock, bind, staff CRUD) show an explicit offline-disabled state. Receipts print from local data.

---

## 4. Monorepo Layout & Local Port Map

```text
baiki/
├── apps/
│   ├── api/                     # Bun + ElysiaJS Modular Monolith (:14000)
│   ├── admin/                   # Online Remote Backoffice SPA (:14100)
│   ├── counter/                 # Offline-First Floor PWA (:14200 — POS, Intake, History, PIN Lock, Dexie Outbox)
│   └── tracker/                 # Zero-Install Mobile SPA (:14300 — /r/$trackingToken & /t/$techToken)
├── packages/
│   ├── db/                      # Drizzle ORM schema (21 tables), migrations & idempotent seed (@baiki/db)
│   ├── shared/                  # Shared zod/v4 schemas, enums, sen formatters & EN/BM keys (@baiki/shared)
│   ├── api-client/              # Typed Eden Treaty client wrapper (@baiki/api-client)
│   └── ui/                      # shadcn/ui components, AfixGadget theme (styles.css) & Baiki primitives (@baiki/ui)
├── docs/                        # PROGRESS.md, design-system.md (binding UI spec)
├── .claude/
│   └── agents/                  # architect.md, builder.md, schema-test-runner.md
├── docker-compose.yml           # PostgreSQL 16 (:5432), Adminer (:8081), RustFS (:9000/:9001)
├── turbo.json                   # Turborepo pipeline (dev, build, typecheck, lint, test)
├── tsconfig.base.json           # Shared strict TypeScript config
├── .env                         # Root environment variables (shared via Vite envDir: "../../")
├── .env.example                 # Committed environment template
├── .oxlintrc.json               # Oxlint rules
└── package.json                 # Bun workspaces ("apps/*", "packages/*")
```

| Service                           | Port            | Env / Notes                                                        |
| :-------------------------------- | :-------------- | :----------------------------------------------------------------- |
| `apps/api` (`@baiki/api`)         | `14000`         | `/api/*`, Better Auth `/api/auth/*`, Scalar OpenAPI `/openapi`     |
| `apps/admin` (`@baiki/admin`)     | `14100`         | `strictPort: true`, `envDir: "../../"`                             |
| `apps/counter` (`@baiki/counter`) | `14200`         | `strictPort: true`, `envDir: "../../"`, Dexie offline cache/outbox |
| `apps/tracker` (`@baiki/tracker`) | `14300`         | `strictPort: true`, `envDir: "../../"`                             |
| PostgreSQL 16 (`baiki-db`)        | `5432`          | `postgres:16-alpine`                                               |
| Adminer (`baiki-adminer`)         | `8081`          | Local DB inspection                                                |
| RustFS (`baiki-storage`)          | `9000` / `9001` | S3 API (`:9000`) & Web Console (`:9001`)                           |

---

## 5. Root Configuration Specifications

### `.env.example` & `.env`

```env
NODE_ENV=development
PORT=14000
DATABASE_URL=postgres://baiki:baiki_secret@localhost:5432/baiki_pos

# Better Auth
BETTER_AUTH_SECRET=replace-with-32-char-random-secret-key
BETTER_AUTH_URL=http://localhost:14000

# Frontend Origins & Vite Public Vars
ADMIN_ORIGIN=http://localhost:14100
COUNTER_ORIGIN=http://localhost:14200
TRACKER_ORIGIN=http://localhost:14300
VITE_API_URL=http://localhost:14000
VITE_TRACKER_URL=http://localhost:14300

# RustFS (S3-Compatible Object Storage)
S3_ENDPOINT=http://localhost:9000
S3_REGION=us-east-1
S3_BUCKET=baiki-assets
S3_ACCESS_KEY=rustfsadmin
S3_SECRET_KEY=rustfsadmin
```

### `docker-compose.yml`

Define three services: `postgres:16-alpine` on `5432` with persistent volume `pgdata`, `adminer` on `8081`, and `rustfs/rustfs:latest` on `9000:9000` & `9001:9001` with `RUSTFS_ACCESS_KEY=rustfsadmin`, `RUSTFS_SECRET_KEY=rustfsadmin`, and volume `rustfs_data`.

---

## 6. Database Schema Specification (21 Tables in `packages/db/src/schema/`)

All primary keys use `uuid("id").primaryKey().$defaultFn(() => Bun.randomUUIDv7())`. All timestamps use `timestamp(..., { withTimezone: true })`. All money columns use `integer("..._sen")` storing MYR amounts in `sen` (`15000` = `RM 150.00`).

1. **`shop.ts` (2 tables):**
   - `shop_settings`: `id`, `shopName` (`"AfixGadget"`), `ssmNumber`, `phone`, `email`, `receiptHeader`, `receiptFooter`, `tncContent` (text), `currency` (`"MYR"`), `updatedAt`.
   - `outlets`: `id`, `code` (unique, e.g. `"KT-HQ"`, `"DGN"`, `"KMM"`, `"BSU"`), `name`, `address`, `phone`, `isActive` (boolean), `createdAt`.
2. **`auth.ts` (4 tables — Better Auth + Staff PIN fields):**
   - `users`: `id`, `name`, `email` (unique), `emailVerified`, `image`, `role` (`"OWNER" | "OUTLET_MANAGER" | "FRONTDESK" | "TECHNICIAN"`), `pinHash` (nullable text, Argon2id), `phone` (WhatsApp number, e.g. `"60123456789"`), `outletId` (FK `outlets.id`, nullable for owner), `status` (`"ACTIVE" | "INACTIVE"`), `createdAt`, `updatedAt`.
   - `sessions`: `id`, `expiresAt`, `token` (unique), `ipAddress`, `userAgent`, `userId` (FK `users.id`), `createdAt`, `updatedAt`.
   - `accounts`: `id`, `accountId`, `providerId`, `userId` (FK `users.id`), `accessToken`, `refreshToken`, `idToken`, `accessTokenExpiresAt`, `refreshTokenExpiresAt`, `scope`, `password`, `createdAt`, `updatedAt`.
   - `verifications`: `id`, `identifier`, `value`, `expiresAt`, `createdAt`, `updatedAt`.
3. **`taxonomy.ts` (4 tables — Pure Visual Picker, Zero Price/Stock):**
   - `categories`: `id`, `name`, `slug` (unique), `imageKey` (nullable), `sortOrder`, `isActive`.
   - `category_scopes`: `id`, `categoryId` (FK `categories.id`), `scope` (`"REPAIR" | "POS"`), unique index `(categoryId, scope)`.
   - `brands`: `id`, `categoryId` (FK `categories.id`), `name`, `logoKey` (nullable), `sortOrder`, `isActive`.
   - `models`: `id`, `brandId` (FK `brands.id`), `name`, `imageKey` (nullable), `sortOrder`, `isActive`.
4. **`catalog.ts` (4 tables — Unified Inventory & Ledger):**
   - `catalog_items`: `id`, `sku` (unique), `barcode` (nullable unique), `name`, `itemType` (`"RETAIL" | "PART" | "SERVICE"`), `categoryId` (nullable FK), `brandId` (nullable FK), `modelId` (nullable FK), `costPriceSen` (`integer`, default 0), `sellingPriceSen` (`integer`, default 0), `isSerialized` (boolean, default false), `trackStock` (boolean, true for `RETAIL`/`PART`, false for `SERVICE`), `lowStockThreshold` (integer, default 3), `imageKey` (nullable), `isActive`, `createdAt`, `updatedAt`.
   - `outlet_stock`: `id`, `outletId` (FK `outlets.id`), `itemId` (FK `catalog_items.id`), `quantity` (integer, default 0), `updatedAt`, unique index `(outletId, itemId)`.
   - `serialized_units`: `id`, `itemId` (FK `catalog_items.id`), `outletId` (FK `outlets.id`), `imeiOrSerial` (unique), `status` (`"IN_STOCK" | "RESERVED" | "SOLD" | "DEFECTIVE"`), `saleItemId` (nullable), `createdAt`.
   - `stock_movements`: `id`, `outletId` (FK `outlets.id`), `itemId` (FK `catalog_items.id`), `movementType` (`"STOCK_IN" | "SALE" | "REPAIR_PART" | "TRANSFER" | "ADJUSTMENT"`), `quantityDelta` (integer, signed), `balanceAfter` (integer), `referenceType` (nullable text), `referenceId` (nullable uuid), `reason` (nullable text), `performedById` (FK `users.id`), `approvedById` (nullable FK `users.id`), `createdAt`.
5. **`repair.ts` (5 tables — Customers, Tickets, Items, Attachments, Audit Logs):**
   - `customers`: `id`, `name`, `phone` (unique, normalized digits), `email` (nullable), `notes` (nullable), `createdAt`, `updatedAt`.
   - `repair_tickets`: `id`, `ticketNumber` (unique, `R-YYMM-XXXX`), `clientMutationId` (nullable unique text for offline idempotency), `outletId` (FK `outlets.id`), `customerId` (FK `customers.id`), `brandId` (nullable FK), `modelId` (nullable FK), `deviceLabel` (text fallback/custom), `imeiOrSerial` (nullable), `passcode` (nullable), `reportedIssue` (text), `diagnosticNotes` (nullable text), `status` (`"INTAKE" | "DIAGNOSING" | "WAITING_PARTS" | "IN_REPAIR" | "READY" | "COMPLETED" | "CANCELLED"`), `estimatedCostSen` (`integer`, default 0), `finalTotalSen` (`integer`, default 0), `depositPaidSen` (`integer`, default 0), `trackingToken` (unique random URL-safe string), `techToken` (unique random URL-safe string), `assignedTechId` (nullable FK `users.id`), `intakeById` (FK `users.id`), `customerSignature` (text base64 data URL), `signedAt` (timestamp), `tncSnapshot` (text), `saleId` (nullable uuid), `createdAt`, `updatedAt`.
   - `repair_ticket_items`: `id`, `ticketId` (FK `repair_tickets.id`), `itemId` (FK `catalog_items.id`), `description` (text), `itemType` (`"PART" | "SERVICE"`), `quantity` (integer), `unitPriceSen` (`integer`), `lineTotalSen` (`integer`), `addedById` (FK `users.id`), `createdAt`.
   - `repair_attachments`: `id`, `ticketId` (FK `repair_tickets.id`), `stage` (`"INTAKE" | "DIAGNOSTIC" | "AFTER_REPAIR"`), `objectKey` (text), `caption` (nullable text), `uploadedById` (nullable FK `users.id`), `createdAt`.
   - `repair_status_logs`: `id`, `ticketId` (FK `repair_tickets.id`), `fromStatus` (nullable text), `toStatus` (text), `note` (nullable text), `changedById` (nullable FK `users.id`), `createdAt`.
6. **`sales.ts` (2 tables — Unified POS Checkout):**
   - `sales`: `id`, `receiptNumber` (unique, `S-YYMM-XXXX`), `clientMutationId` (nullable unique text for offline idempotency), `outletId` (FK `outlets.id`), `customerId` (nullable FK `customers.id`), `subtotalSen` (`integer`), `discountAmountSen` (`integer`, default 0), `discountApprovedById` (nullable FK `users.id`), `totalAmountSen` (`integer`), `paymentMethod` (`"CASH" | "CARD" | "QR_DUITNOW" | "TRANSFER" | "SPLIT"`), `amountTenderedSen` (`integer`), `changeGivenSen` (`integer`), `status` (`"COMPLETED" | "VOIDED"`), `voidReason` (nullable text), `voidApprovedById` (nullable FK `users.id`), `voidedAt` (nullable timestamp), `cashierId` (FK `users.id`), `createdAt`.
   - `sale_items`: `id`, `saleId` (FK `sales.id`), `lineType` (`"RETAIL" | "SERVICE" | "REPAIR_TICKET"`), `itemId` (nullable FK `catalog_items.id`), `repairTicketId` (nullable FK `repair_tickets.id`), `serializedUnitId` (nullable FK `serialized_units.id`), `description` (text), `quantity` (integer), `unitPriceSen` (`integer`), `lineTotalSen` (`integer`).

---

## 7. Phased Execution Plan (Phase 0 → Phase 5)

### Phase 0 — Turborepo, Packages (`db`, `shared`, `api-client`, `ui`) & Vertical Slice

- **Phase 0A — Root Monorepo & Workspace Scaffold:**
  - Invoke `architect` to lock workspace config (`package.json`, `turbo.json` with `dev`, `build`, `typecheck`, `lint`, `test`, `tsconfig.base.json`, `.oxlintrc.json`, `.env`, `.env.example`, `docker-compose.yml`).
  - `builder` scaffolds `packages/db`, `packages/shared` (with `zod/v4` and `formatSen()`/`parseSen()`), `packages/api-client` (`createApiClient(baseUrl)` via `@elysiajs/eden`), `packages/ui`, `apps/api` (`:14000` with `@elysiajs/cors` + `@elysiajs/openapi`), and three React + Vite + TypeScript SPAs: `apps/admin` (`:14100`), `apps/counter` (`:14200`), and `apps/tracker` (`:14300`).
  - Configure every Vite app with `envDir: "../../"`, `strictPort: true`, `@tanstack/router-plugin` (before `react()`), `src/routes/__root.tsx`, and `@tanstack/react-query`. Create `apps/tracker/src/routes/r.$trackingToken.tsx` and `apps/tracker/src/routes/t.$techToken.tsx`.
  - **Done Criteria:** `docker compose up -d` starts Postgres, Adminer, and RustFS; `bun run dev` starts all 4 apps concurrently and `bun run typecheck` passes with zero errors.
- **Phase 0B — Full 21-Table Drizzle Schema, Migration & Idempotent Seed (`packages/db`):**
  - `builder` implements `packages/db/drizzle.config.ts` (reading `../../.env`), `packages/db/src/index.ts` (`postgres` client + `db` + `DbTx` type), all 6 schema files + `relations.ts` + `schema/index.ts`, and `packages/shared/src/schemas/*.ts` (`zod/v4` contracts).
  - `schema-test-runner` runs `bunx drizzle-kit generate`, `bunx drizzle-kit migrate`, and builds/executes idempotent `packages/db/src/seed.ts` (`bun run db:seed`) seeding `shop_settings`, **4 Terengganu branches** (`KT-HQ` Kuala Terengganu HQ, `DGN` Dungun, `KMM` Kemaman, `BSU` Besut), 1 `OWNER` (`owner@afixgadget.my` / `Owner1234!`, PIN `1111`), 1 `OUTLET_MANAGER` (PIN `2222`), 1 `FRONTDESK` at `KT-HQ` (PIN `3333`), 1 `TECHNICIAN` at `KT-HQ` with WhatsApp phone (`PIN 4444`), starter taxonomy, and sample catalog items + stock.
  - **Done Criteria:** `drizzle-kit migrate` creates all 21 tables; running `bun run db:seed` twice succeeds idempotently.
- **Phase 0C — Vertical Slice Verification:**
  - `builder` implements `apps/api/src/modules/shop/` (`GET /api/outlets`) and renders live outlets in `apps/counter` via `@baiki/api-client` + `useQuery`.
  - **Done Criteria:** `http://localhost:14200` displays all 4 Terengganu branches fetched from `:14000` with full Eden Treaty type inference.

### Phase 1 — Auth, Counter PIN Switching & RBAC Guards

- **Phase 1A — Better Auth & Argon2id 4-Digit PIN Security (`apps/api/src/lib/auth.ts`):**
  - Invoke `architect` to review cookie security, terminal binding, and PIN lockout boundaries.
  - `builder` configures `betterAuth` with `drizzleAdapter(db, { provider: "pg", schema, usePlural: true })`, `emailAndPassword`, custom user fields (`role`, `pinHash`, `phone`, `outletId`, `status`), and `Bun.randomUUIDv7()`.
  - Implement `hashPin(pin)` / `verifyPin(pin, hash)` via `Bun.password` (**Argon2id** default) and an in-memory sliding-window rate limiter (`max 5 failed attempts per 60s` per terminal/token key).
  - Mount `/api/auth/*` on `apps/api/src/index.ts` with credentialed CORS (`credentials: true`) for `:14100`, `:14200`, and `:14300`.
  - **Done Criteria:** Owner email/password sign-in returns session cookie; PIN verification locks out for 60s after 5 bad attempts.
- **Phase 1B — Terminal Binding, Shift PIN Switch & Staff CRUD (`apps/api/src/modules/auth/`):**
  - `POST /api/auth/terminal/bind`: Verifies `OWNER` credentials and sets long-lived `HttpOnly` cookie `baiki_terminal_outlet` (`outletId`).
  - `POST /api/auth/pin/unlock`: Requires valid `baiki_terminal_outlet`, verifies 4-digit PIN against active staff in that outlet (or `OWNER`), sets `HttpOnly` cookie `baiki_staff_session` (`staffId`, `outletId`), and returns active staff profile.
  - `POST /api/auth/pin/lock` & `GET /api/auth/me`: Clears staff cookie (preserving terminal binding) and returns current terminal + active staff state.
  - `/api/staff` CRUD (`GET`, `POST`, `PATCH /:id`, `PATCH /:id/pin`): Owner/manager endpoints to manage staff, outlet assignments, WhatsApp phone numbers, and Argon2id 4-digit PINs.
  - **Done Criteria:** Counter terminal remains bound to `KT-HQ` across lock/unlock cycles while swapping between `FRONTDESK` (`3333`) and `TECHNICIAN` (`4444`).
- **Phase 1C — Elysia RBAC Macros & Manager PIN Override (`apps/api/src/middleware/guards.ts`):**
  - Implement reusable Elysia `.macro()` guards: `counterAuth` (resolves `outletId` + active `staff` from cookies), `adminAuth` (resolves Better Auth session for `OWNER` or `OUTLET_MANAGER`), and `requireRole([...roles])`.
  - Implement `verifyManagerPin(outletId, pin)` returning approving `managerId` (`OWNER` or `OUTLET_MANAGER` for that outlet) or throwing HTTP `403`.
  - `builder` writes `bun:test` tests for PIN rate limiting and RBAC guards; `schema-test-runner` runs `bun test` and `bun run typecheck`.
  - **Done Criteria:** Unauthorized role calls return `403`; valid manager PIN returns `approvingStaff.id`; all auth tests pass.

### Phase 2 — RustFS Storage, Shop Settings & Visual Taxonomy

- **Phase 2A — RustFS S3 Presigned Uploads (`apps/api/src/lib/storage.ts` & `modules/storage/`):**
  - Configure `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` targeting `S3_ENDPOINT` (`forcePathStyle: true`) and ensure `S3_BUCKET` exists on startup.
  - `POST /api/storage/presign-upload` (validated via `zod/v4`): accepts `folder` (`taxonomy | catalog | repairs`), `contentType` (`image/*`), and `fileName`; returns `{ uploadUrl, objectKey, publicUrl }`.
  - **Done Criteria:** Browser `PUT` to `uploadUrl` uploads an image to RustFS and resolves cleanly via `objectKey`.
- **Phase 2B — Shop Settings, Outlets & Scoped Taxonomy (`modules/shop/`, `modules/taxonomy/`):**
  - `GET /api/shop/settings` & `PATCH /api/shop/settings` (owner only: receipt header/footer, master `tncContent`).
  - `GET /api/outlets`, `POST /api/outlets`, `PATCH /api/outlets/:id`.
  - `GET /api/taxonomy/categories?scope=REPAIR|POS` returning nested active `brands` and `models`, plus admin CRUD routes for categories, scopes, brands, and models.
  - **Done Criteria:** `GET /api/taxonomy/categories?scope=REPAIR` returns nested Apple/Samsung/Xiaomi brands and models.

### Phase 3 — Catalog & Atomic Multi-Branch Inventory

- **Phase 3A — Unified Catalog CRUD & Barcode/SKU Lookup (`modules/inventory/`):**
  - `GET /api/inventory/items` (supports `?search=`, `?barcode=`, `?itemType=RETAIL|PART|SERVICE`, `?outletId=` including live stock counts per outlet).
  - `POST /api/inventory/items` & `PATCH /api/inventory/items/:id`: Creates/updates `catalog_items` (prices in integer `sen`) and initializes `0`-quantity `outlet_stock` rows across all active outlets when `trackStock === true`.
  - **Done Criteria:** Querying an exact `barcode` or `sku` returns the item with `sellingPriceSen`, `trackStock`, and branch stock levels.
- **Phase 3B — Atomic `applyStockMovement` Engine & Multi-Branch Transfers:**
  - Invoke `architect` to verify row locking, serialized IMEI transitions, and `409` conflict semantics.
  - `builder` implements `applyStockMovement(tx, params)` in `modules/inventory/service.ts`:
    - Locks/upserts `outlet_stock` row for `(outletId, itemId)` (`FOR UPDATE`).
    - Computes `newBalance = currentQty + quantityDelta`. Throws HTTP `409` on negative stock unless explicit owner-approved `allowNegative` override is passed.
    - Updates `outlet_stock.quantity` and inserts an immutable `stock_movements` audit record.
  - Build endpoints: `GET /api/inventory/stock` (cross-branch matrix across all 4 branches), `POST /api/inventory/stock-in` (adds stock + optional IMEIs into `serialized_units`), `POST /api/inventory/transfer` (atomically deducts from `fromOutletId` and adds to `toOutletId` inside one `db.transaction()`), `POST /api/inventory/adjust` (requires `verifyManagerPin` + `reason`), and `GET /api/inventory/movements`.
  - `builder` writes `bun:test` tests for atomic stock deductions, inter-branch transfers, and `409` insufficient-stock/IMEI conflicts; `schema-test-runner` runs `bun test`.
  - **Done Criteria:** Transferring `3` units from `KT-HQ` to `DGN` atomically updates both branch balances and writes 2 balanced `TRANSFER` rows in `stock_movements`.

### Phase 4 — Repair Workbench, History & Unified POS Checkout

- **Phase 4A — Customer Upsert, Repair Intake & Searchable History (`modules/repair/`):**
  - `GET /api/customers/lookup?phone=...` for instant repeat-customer autofill.
  - `POST /api/repairs` (inside `db.transaction()`, idempotent via optional `clientMutationId`):
    - Upserts customer by normalized `phone`.
    - Generates sequential `ticketNumber` (`R-YYMM-0001`), cryptographically random `trackingToken` and `techToken`.
    - Snapshots current `shop_settings.tncContent` into `tncSnapshot`, stores `customerSignature` + `signedAt`.
    - Inserts initial `INTAKE` row in `repair_status_logs` and optional `INTAKE` photo keys in `repair_attachments`.
  - `GET /api/repairs` (paginated Repair History, filterable by `outletId`, `status`, `search` across ticket number, customer name/phone, device, IMEI) & `GET /api/repairs/:id`.
  - **Done Criteria:** Intake creates ticket with frozen `tncSnapshot`, `trackingToken`, and `techToken`, immediately queryable in `GET /api/repairs`.
- **Phase 4B — Counter & Mobile Tech Workbench (`/t/$techToken`) + Public Tracker (`/r/$trackingToken`):**
  - **Public Customer Endpoint:** `GET /api/public/repairs/:trackingToken` — returns **only** safe customer fields (`ticketNumber`, `outletName`, `deviceLabel`, `status`, `diagnosticNotes`, `estimatedCostSen`, `finalTotalSen`, `items`, `attachments`, `statusLogs`, `shopInfo`). **Strictly strips** `techToken`, `passcode`, internal `costPriceSen`, and staff PIN hashes.
  - **PIN-Gated Tech Token Endpoints:**
    - `POST /api/public/tech-tickets/:techToken/unlock` — verifies 4-digit PIN of any active technician/manager/owner (rate-limited) and sets scoped `HttpOnly` cookie `baiki_tech_session` bound to `ticketId` + `staffId`. Rejects if ticket status is `COMPLETED` or `CANCELLED`.
    - `GET /api/public/tech-tickets/:techToken`, `PATCH .../status`, `POST .../attachments`, `POST .../items`, `DELETE .../items/:itemId` — allows updating diagnostic notes, advancing status (`DIAGNOSING → WAITING_PARTS → IN_REPAIR → READY`), uploading `DIAGNOSTIC` / `AFTER_REPAIR` photos to RustFS, and adding `PART` (atomically calling `applyStockMovement` with `-quantity` as `REPAIR_PART` on the ticket's `outletId`) or `SERVICE` items while recalculating `finalTotalSen` in integer `sen`.
  - Mirror identical workbench mutations on authenticated counter routes (`/api/repairs/:id/*`).
  - **Done Criteria:** Technician unlocks `/t/$techToken` with PIN `4444`, uploads an `AFTER_REPAIR` photo, adds a `PART` (decrementing `KT-HQ` stock), and sets status to `READY`.
- **Phase 4C — Unified POS Checkout, Sales History & Manager-PIN Voids (`modules/sales/`):**
  - Invoke `architect` to verify checkout transaction ordering, serialized IMEI locking, void reversals, and offline `clientMutationId` idempotency.
  - `POST /api/sales` (inside `db.transaction()`, idempotent via optional `clientMutationId`):
    - Accepts mixed cart lines: `RETAIL` items (with optional `serializedUnitId`), `SERVICE` items, and `REPAIR_TICKET` (`repairTicketId` in `READY` status, charging `finalTotalSen - depositPaidSen`).
    - If `discountAmountSen > 0`, calls `verifyManagerPin(outletId, managerPin)` and stores `discountApprovedById`.
    - Computes `subtotalSen`, `totalAmountSen`, and `changeGivenSen` in exact integer `sen`.
    - Generates sequential `receiptNumber` (`S-YYMM-0001`), inserts `sales` + `sale_items`, calls `applyStockMovement` (`SALE`) for stock-tracked retail lines, marks `serialized_units` as `SOLD` (returning `409` if already sold), and transitions settled `repair_tickets` to `COMPLETED` (`saleId` linked, `statusLogs` updated).
  - `GET /api/sales` (paginated Sales History) & `GET /api/sales/:id` (receipt reprint payload).
  - `POST /api/sales/:id/void` (inside `db.transaction()`): Requires `verifyManagerPin`, marks sale `VOIDED`, reverses stock movements (`ADJUSTMENT` / restock), reverts `serialized_units` to `IN_STOCK`, and reverts settled repair tickets back to `READY`.
  - `builder` writes `bun:test` tests for POS checkout, `409` duplicate IMEI/stock conflicts, `clientMutationId` idempotency, and voids; `schema-test-runner` runs `bun test`.
  - **Done Criteria:** Checking out a `READY` repair ticket + 1 retail item marks the repair `COMPLETED`, deducts stock, and appears in `GET /api/sales`.

### Phase 5 — Design System & Atomic UI (`packages/ui`) & Frontend Apps (`counter`, `admin`, `tracker`)

> **Frontend Build Principle:** Build the **shadcn/ui + AfixGadget design system and small, single-purpose primitives first** (`Phase 5A-Pre` in `packages/ui`). Verify each component's props, states, 48px sizing and dark/light rendering. Then compose them into thin pages (`< 200 lines` per file). Every screen follows `docs/design-system.md` (consistent control heights, one field surface, touch-friendly, offline-first). Use only semantic tokens, with no ad-hoc colours, heights or one-off CSS.

- **Phase 5A-Pre — Design System Foundation + Atomic Primitives (`packages/ui/src/`):**
  - **Foundation:**
    - Add deps: `tailwindcss` v4, `@tailwindcss/vite`, `tw-animate-css`, `shadcn`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, Radix primitives (via the shadcn CLI), `@fontsource-variable/outfit` and `@fontsource-variable/fira-code`.
    - Add `packages/ui/components.json` (shadcn monorepo setup, `style: new-york`, `cssVariables: true`).
    - Add `packages/ui/src/styles/globals.css`, copied verbatim from `docs/design-system.md` §6 and exported as `@baiki/ui/styles.css`.
    - Add `lib/utils.ts` (`cn`) and `lib/field.ts` (`fieldVariants`).
    - Wire every Vite app with `@tailwindcss/vite` and a `src/styles.css` that imports `@baiki/ui/styles.css`.
    - Add `ThemeProvider` (`.dark` on `<html>`; counter defaults to dark).
  - **shadcn base components** (generated, then patched to `h-(--control-h)` + `fieldVariants`, and stripped of `sm`/`xs` sizes): button, input, textarea, label, select, checkbox, card, badge, separator, dialog, sheet, drawer, dropdown-menu, tabs, toggle, toggle-group, tooltip, table, skeleton, scroll-area, sonner, command.
  - **Layout/selection primitives:** `AppShell` (4px yellow top bar, header, `SidebarNav` with icon-rail/drawer modes), `PageHeader` (`afix-accent-bar`), `SummaryPanel`, `StickyFooterNav`, `EmptyState`, `SelectableTile`, `StepperTabs`, `SegmentedToggle` (EN/MS, DARK/LIGHT), `StatusChip`, `ConnectionIndicator` + `useOnlineStatus`.
  - **Domain primitives** (`< 150 lines` each, strict TypeScript props):
    - `PinPad.tsx`: 4-digit keypad (≥ 64px keys, `1-9 / ESC 0 ⌫` grid), four masked boxes, error/lockout countdown state, and physical keyboard parity (`[0-9]`, `[BACKSPACE]`, `[ESC]`).
    - `FormField.tsx` / `CurrencyInput.tsx` / `PhoneInput.tsx`: Semantic label + error wrapper, integer `sen` (`RM`) input/formatter, and Malaysian phone normalizer (`601...`).
    - `BarcodeScannerInput.tsx` & `useBarcodeScanner.ts`: Rapid HID wedge keystroke detector ending with `Enter`.
    - `StatusBadge.tsx`: Semantic status indicator for repair stages and sale statuses.
    - `SignaturePad.tsx`: HTML5 `<canvas>` signature pad with `Clear` button and base64 PNG export (extracted cleanly from legacy `signature-pad.tsx`).
    - `PhotoUploader.tsx`: Presigned RustFS direct image uploader with camera capture (`accept="image/*" capture="environment"`), preview thumbnail, and stage tag (`INTAKE | DIAGNOSTIC | AFTER_REPAIR`).
    - `ThermalReceipt80mm.tsx`: `data-print="receipt-80mm"` 80mm receipt template (renders from local data so it prints offline) supporting Repair Intake Tickets (with QR code for `/r/$trackingToken` + frozen T&C) and POS Sales Receipts.
    - `ManagerPinModal.tsx`: shadcn `Dialog` (full-screen `Sheet` on phones) wrapping `PinPad.tsx` to capture an approving manager PIN. It shows an offline-disabled state when there is no network.
  - **Done Criteria:**
    - `packages/ui` and all apps pass `bun run typecheck`, `bun run lint` and `bun run build`.
    - The counter renders the theme in dark and light, with square corners and self-hosted fonts.
    - Every Input, Select trigger and Button measures 48px, and inputs and selects share the same `bg-field` surface.
    - No raw hex or palette colours appear in `apps/*`, and there are no Next.js imports.
- **Phase 5A — `apps/counter` (`:14200`) Shell, Shift Lock, Repair Intake & Repair History:**
  - Follow the reference layouts in `docs/design-system.md` §1.
  - **Offline foundation:** configure `vite-plugin-pwa` (precache shell + fonts, installable manifest), a Dexie read cache (outlets, taxonomy, shop settings/T&C, staff), TanStack Query `networkMode: "offlineFirst"`, and the header `ConnectionIndicator`.
  - Compose `CounterShell.tsx` (`AppShell`: branch + terminal badge, staff dropdown, `LOCK COUNTER`) + `PinLockOverlay.tsx` in `__root.tsx`.
  - Add `bind.tsx`: a one-time owner outlet binding screen with the split layout (headline + terminal/branch status cards on the left, sign-in card on the right with a "bind this device" checkbox revealing `TERMINAL NAME | BRANCH`).
  - Compose `intake.tsx` as a 6-step `StepperTabs` flow (Device Type → Brand & Model → Issue → Customer → Tech & Terms → Summary). It uses `SelectableTile` pickers, a right-hand `SummaryPanel` (bottom sheet on tablet/phone) and a `StickyFooterNav`. Submission queues through the outbox with `clientMutationId`. Build it from small step components (`DevicePickerStep.tsx`, `CustomerIssueStep.tsx`, `TermsSignatureStep.tsx`, `ThermalReceipt80mm.tsx`).
  - Compose `repairs.tsx` from `RepairHistoryTable.tsx`, `RepairDetailDrawer.tsx`, and `WhatsappHandoffModal.tsx` (`wa.me` deep link + QR code for `/t/$techToken`).
  - **Done Criteria:** Complete repair intake flow renders 80mm print view with QR and generates a valid `wa.me` technician handoff link.
- **Phase 5A.1 — Counter Hardening & Playwright E2E Verification (`apps/counter`, `scripts/`):**
  - Extend `scripts/visual-check.ts` (Playwright, headless Chromium) into an E2E check exposed as a root `test:e2e` script. It covers bind → PIN unlock → full 6-step intake (tiles, customer lookup, technician, signature drawn on the canvas) → 80mm receipt (`page.pdf` at 80mm width plus a screenshot, QR present) → repair history → detail drawer → `WhatsappHandoffModal` (asserts the `wa.me/<digits>?text=` URL contains `/t/<techToken>`) → offline intake (`context.setOffline(true)`, `PENDING SYNC` + `QUEUED`) → reconnect replays it to `SYNCED`. Also assert the service worker registers and the manifest is valid.
  - Add `bun:test` coverage for `GET /api/counter/technicians` and the `assignedTechId` validation (`400 INVALID_TECHNICIAN` for another outlet's technician or a non-technician).
  - Add a semantic `--success` token (light + dark) in `globals.css` and `docs/design-system.md`. Use it for "ok" `StatusChip`/`ConnectionIndicator` tones instead of `chart-3`.
  - UI fixes found by the visual check: singular/plural subtitles (`1 brand`), phone header keeps the branch code badge visible (truncate the name, not the badge), the bind screen's yellow diagonal panel (design-system §1), and category/brand/model images on `SelectableTile` when `imageKey` is set (icon fallback otherwise).
  - Split vendor chunks (`build.rollupOptions.output.manualChunks`: react, tanstack, radix/ui, dexie) so no counter or admin chunk exceeds Vite's 500 kB advisory.
  - **Branding:** the owner-supplied logo is already trimmed into `packages/ui/src/assets/brand/`: `afixgadget-logo.png` (black on white, the master), plus `afixgadget-logo-black.png` and `afixgadget-logo-white.png` (transparent). Branded icons are already in `apps/counter/public/`: `pwa-192.png`, `pwa-512.png`, `pwa-maskable-512.png`, `apple-touch-icon.png` and `favicon-64.png`.
    - Wire the icons: manifest entries including `purpose: "maskable"`, `<link rel="icon">` and `apple-touch-icon` in `index.html`, and remove the old `favicon.svg`.
    - Export a `BrandLogo` primitive from `@baiki/ui` that picks the black or white variant from the resolved theme, so no `dark:` colour overrides are needed. Use it in the `AppShell` header (replacing the `BAIKI` wordmark), on the bind/PIN split screens, and in `ThermalReceipt80mm` (black variant, prints on thermal paper).
  - Compare `packages/ui/src/components/signature-pad.tsx` against the legacy `../afixgadget-baiki/modules/repair/components/signature-pad.tsx` and port any missing behaviour, such as devicePixelRatio scaling, pointer capture, resize handling or empty-canvas detection.
  - **Done Criteria:** `bun run test:e2e` passes against a seeded DB and running dev servers, reproducing the 5A Done Criteria in a real browser. Dark/light screenshots at 390/820/1440px show 48px controls and one field surface per theme. No build chunk warnings.
- **Phase 5A.2 — EN/MS i18n (`packages/shared`, `packages/ui`, `apps/counter`):**
  - Extract the EN/MS strings from the legacy `../afixgadget-baiki/modules/shared/language.tsx`, a flat `translations.en` / `translations.ms` object of about 1000 lines.
    - Keep only the keys the new apps use, renamed into dotted namespaces (`nav.*`, `intake.*`, `repairs.*`, `pos.*`, `receipt.*`, `pin.*`, `common.*`).
    - Store strings in sentence case: legacy values such as `"OPERATIONS"` lose their baked-in uppercase.
    - Write new keys for strings the legacy file lacks, and flag the new MS strings for native review.
  - Add a typed dictionary in `packages/shared/src/i18n/` (`en.ts` as the key source, `ms.ts` typed `Record<keyof typeof en, string>` so a missing key fails typecheck), plus `t(key, params?)` with `{name}` interpolation and plural-aware helpers.
  - Add `I18nProvider` + `useT()` in `packages/ui` (persists `baiki-locale` in `localStorage`, default `EN`, locale values `EN | MS`). Add the EN/MS `SegmentedToggle` to the sidebar footer above DARK/LIGHT (design-system §5).
  - Route every visible string in `packages/ui` primitives (PinPad labels, `ThermalReceipt80mm` labels, `ManagerPinModal`, `ConnectionIndicator`, `EmptyState` defaults) and `apps/counter` through `t()`. Strings are stored in sentence case; uppercase comes from CSS only.
  - Add a `bun:test` that asserts EN and MS have identical key sets and matching interpolation placeholders.
  - **Done Criteria:** Toggling EN/MS on the counter switches every visible string, including the printed 80mm receipt. The choice survives reload. The E2E check passes in both locales.
- **Phase 5A.3 — Offline-Safe Repair Tracking QR (`apps/api`, `packages/shared`, `apps/counter`):**
  - Invoke `architect` to decide how an intake printed offline gets a working customer QR. Recommended: the counter generates the `trackingToken` client-side (`crypto.getRandomValues`, ≥ 128 bits, URL-safe) and sends it with `clientMutationId`. The server validates its format and uniqueness, keeps it, and still generates `techToken` server-side. The tracker shows a "ticket syncing, check back shortly" state for a token not yet on the server.
  - Update `createRepairSchema`, `POST /api/repairs` (accepts and validates an optional client token, `409` on collision so the outbox regenerates) and the public tracker endpoint's not-found response.
  - `builder` writes `bun:test` tests for token validation, collisions and idempotent replay; `schema-test-runner` runs `bun test`.
  - **Done Criteria:** An intake created offline prints a receipt whose QR resolves to the real ticket at `/r/$trackingToken` once the outbox syncs, without reprinting.
- **Phase 5B — `apps/counter` (`:14200`) Unified POS, Sales History & Dexie Offline Outbox:**
  - Compose `index.tsx` (Unified POS: catalog + ready-repairs column on the left, `PosCartPanel` summary on the right with subtotal/discount/payment/total and one `xl` `COMPLETE SALE` CTA) from `CatalogGrid.tsx` (with `CrossBranchStockDrawer.tsx` across all 4 Terengganu branches), `ReadyRepairsModal.tsx`, `PosCartPanel.tsx`, and `ThermalReceipt80mm.tsx`.
  - Compose `sales.tsx` from `SalesHistoryTable.tsx`, `SaleDetailDrawer.tsx`, and `ManagerPinModal.tsx` void flow.
  - Extend the 5A Dexie cache with the catalog and ready repairs. Complete the idempotent `clientMutationId` outbox (ordered replay, `QUEUED/SYNCING/SYNCED/FAILED` UI with retry, `PENDING SYNC` mark on offline receipts) for intake and POS checkout.
  - **Done Criteria:** Scanning a barcode adds item to cart; settling a mixed cart prints an 80mm receipt; offline mutations replay idempotently via `clientMutationId`.
- **Phase 5C — `apps/admin` (`:14100`) Backoffice & `apps/tracker` (`:14300`) Mobile SPA:**
  - **`apps/admin`:** `login.tsx` (unbound Better Auth login), `inventory.tsx` (`StockMatrixTable.tsx`, `StockInModal.tsx`, `TransferStockModal.tsx`, `StockAdjustmentModal.tsx`, `MovementLedgerTable.tsx`), `catalog.tsx` (`CatalogItemFormModal.tsx` + `TaxonomyManager.tsx`), `staff.tsx` (`StaffTable.tsx` + `StaffFormModal.tsx`), and `settings.tsx` (`OutletFormModal.tsx` + `ShopSettingsForm.tsx`).
  - **`apps/tracker`:** `r.$trackingToken.tsx` (`RepairStatusStepper.tsx`, `RepairCostBreakdown.tsx`, `RepairPhotoGallery.tsx`) and `t.$techToken.tsx` (`PinPad.tsx` unlock + `TechTicketWorkbench.tsx`).
  - Both apps use the same `@baiki/ui` shell, tokens and 48px controls. The tracker is phone-first, and `/t/$techToken` reuses `PinPad` with `PhotoUploader` camera capture.
  - **Done Criteria:** All routes in `admin` and `tracker` build cleanly (`bun run build`) and pass end-to-end flows.
- **Phase 5D — Deepsky CSV Importer & Singapore VPS Production Cutover:**
  - Create `apps/api/src/scripts/import-deepsky.ts` (idempotent CLI script accepting `--file` and `--outlet` to parse Deepsky POS CSV exports, convert RM prices to integer `sen`, upsert `catalog_items`, and set initial `outlet_stock` via `applyStockMovement`).
  - Create `Dockerfile` (using `turbo prune api --docker` on `oven/bun:1`) and `Caddyfile` for Singapore VPS reverse proxying (`api.afixgadget.my → :14000`, `admin.afixgadget.my`, `pos.afixgadget.my`, `track.afixgadget.my`) with automatic TLS, PostgreSQL 16, and RustFS.
  - **Done Criteria:** `bun run typecheck`, `bun run lint`, `bun test`, and `bun run build` pass across all workspaces with zero errors.
