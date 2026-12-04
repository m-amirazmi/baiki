# Baiki POS Build Progress

Source of truth for phases: `CLAUDE.md` section 7. Last verified: 2026-12-05 against commit `bf9af1e`.

Legend: `[x]` code exists, `[~]` partial (missing piece noted), `[ ]` not started.
Verification: API and counter were checked live (`curl`). `typecheck`, `lint`, and `bun test` were not re-run for this update.

## Phase 0 - Monorepo, Packages & Vertical Slice

- [x] **0A** Root monorepo & workspace scaffold. `97db13e`, `f42cc75`, `bc831fb`, `0c6ec60`, `04f0982`
  - Root config (`package.json`, `turbo.json`, `tsconfig.base.json`, `.oxlintrc.json`, `.env`, `.env.example`, `docker-compose.yml`) present.
  - `apps/api`, `apps/admin`, `apps/counter`, `apps/tracker` scaffolded; tracker has `r.$trackingToken.tsx` and `t.$techToken.tsx`.
  - `packages/db`, `shared`, `api-client`, `ui` scaffolded.
- [x] **0B** Full 21-table Drizzle schema, migration & idempotent seed. `85fe1ab`, `e3144d5`, `286eaef`, `a2993c3`
  - 21 tables confirmed in `packages/db/src/schema/*.ts`.
  - Migrations `0000_long_valkyrie.sql` and `0001_uppercase_user_roles.sql` present.
  - `seed.ts` seeds 4 outlets, 4 staff, taxonomy, and stock.
  - Not re-run: `drizzle-kit migrate` and `db:seed` twice.
- [x] **0C** Vertical slice: `GET /api/outlets` rendered in counter. `acb36a2`, `799f901`
  - Live check: `GET :14000/api/outlets` returns all 4 Terengganu branches (KT-HQ, DGN, KMM, BSU).
  - Live check: counter dev server `:14200` returns 200. Code path is `counter-home.tsx` via `api.outlets.get()` with `useQuery`.
  - Not checked: rendered DOM (no headless browser installed).

## Phase 1 - Auth, Counter PIN Switching & RBAC Guards

- [x] **1A** Better Auth & Argon2id 4-digit PIN. `27fc723`, `5fdb5e1`
  - `lib/auth.ts` (`betterAuth`, drizzle adapter, `emailAndPassword`, `Bun.randomUUIDv7`).
  - `lib/pin.ts` (`hashPin`/`verifyPin`), `lib/rate-limit.ts` (sliding window), with tests.
  - Not re-run: owner sign-in cookie check and 60s lockout.
- [x] **1B** Terminal bind, PIN unlock/lock, `/me`, staff CRUD. `b611b04`, `3a940e4`
  - Routes: `POST /api/auth/terminal/bind`, `/pin/unlock`, `/pin/lock`, `GET /api/auth/me`.
  - Routes: `/api/staff` `GET`, `POST`, `PATCH /:id`, `PATCH /:id/pin`.
  - Not re-run: `KT-HQ` binding across FRONTDESK/TECHNICIAN swaps.
- [x] **1C** Elysia RBAC macros & manager PIN override. `99f21fc`, `bf9af1e`
  - `middleware/guards.ts`: `counterAuth`, `adminAuth`, `requireRole`, with tests.
  - `middleware/manager-pin.ts`: `verifyManagerPin`, with tests.
  - Not re-run: 403 responses on unauthorized role calls.

## Phase 2 - RustFS Storage, Shop Settings & Visual Taxonomy

- [~] **2A** RustFS S3 presigned uploads
  - Done: `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` in `apps/api/package.json`.
  - Missing: `lib/storage.ts`, `modules/storage/`, bucket check on startup, `POST /api/storage/presign-upload`.
- [~] **2B** Shop settings, outlets CRUD & scoped taxonomy
  - Done: `modules/shop/` has `GET /api/outlets` only (from 0C).
  - Missing: `GET`/`PATCH /api/shop/settings`, `POST`/`PATCH /api/outlets`, `modules/taxonomy/` (empty directory).

## Phase 3 - Catalog & Atomic Multi-Branch Inventory

- [ ] **3A** Unified catalog CRUD & barcode/SKU lookup
  - `modules/inventory/` is an empty directory.
- [ ] **3B** Atomic `applyStockMovement` engine & transfers
  - No `applyStockMovement` exists. Requires `architect` first.

## Phase 4 - Repair Workbench, History & Unified POS

- [ ] **4A** Customer upsert, repair intake & searchable history
  - `modules/repair/` is an empty directory.
- [ ] **4B** Counter & tech workbench (`/t/$techToken`) + public tracker (`/r/$trackingToken`)
  - Tracker has scaffold routes and pages only (`0A`). Requires `architect` first.
- [ ] **4C** Unified POS checkout, sales history & manager-PIN voids
  - `modules/sales/` is an empty directory. Requires `architect` first.

## Phase 5 - UI Primitives & Frontend Apps

- [ ] **5A-Pre** Unstyled atomic primitives in `packages/ui`
  - `packages/ui/src/index.ts` is an empty `export {}`. No components yet.
- [ ] **5A** Counter shell, shift lock, repair intake & history
  - Counter has only the 0C scaffold (`counter-home.tsx`, root layout). No `CounterShell`, `PinLockOverlay`, `bind`, `intake`, or `repairs`.
- [ ] **5B** Counter unified POS, sales history & Dexie outbox
  - Not started.
- [ ] **5C** Admin backoffice & tracker mobile SPA
  - Admin has `admin-home.tsx` scaffold only. Tracker has `repair-tracking-page.tsx` and `tech-workbench-page.tsx` scaffolds only.
- [ ] **5D** Deepsky CSV importer & production cutover
  - No `import-deepsky.ts`, `Dockerfile`, or `Caddyfile`.

## Next up

**2A - RustFS S3 presigned uploads** (`apps/api/src/lib/storage.ts`, `modules/storage/`).
`architect` is not required for 2A per CLAUDE.md section 1. `builder` implements it, then `schema-test-runner` runs typecheck, lint, and test. Run `/clear` after the sub-phase.
