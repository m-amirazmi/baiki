# Baiki POS Build Progress

Source of truth for phases: `CLAUDE.md` section 7. Last updated: 2026-12-05, HEAD `77c4ad5`. Phases 0 to 4 (backend, shared contracts, Eden types) and Phase 5A-Pre (design system and primitives) are complete. Commits up to `22c9c14` were local-only per the earlier update. `2f2ead3` to `77c4ad5` are reported as pushed to origin/dev; the branch shows no ahead count against `origin/dev`.

Legend: `[x]` code exists, `[~]` partial (missing piece noted), `[ ]` not started.
Verification: API and counter were checked live (`curl`) in an earlier update. For 2A, the caller reported `typecheck`, `lint`, and `bun test` (102 pass) as passing. Not tested against live RustFS. The route guard branching in `modules/storage/routes.ts` has no automated test.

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

- [x] **2A** RustFS S3 presigned uploads. `897a3bf`, `69c8153`
  - `lib/storage.ts`: S3 client with `forcePathStyle`, `ensureBucket` on startup, presign.
  - `lib/object-key.ts` with `object-key.test.ts`.
  - `modules/storage/routes.ts`: `POST /api/storage/presign-upload`. Admin-origin requests need an OWNER or OUTLET_MANAGER session. Other origins need a counter staff session.
  - `packages/shared/src/schemas/storage.ts` (zod/v4 contracts).
  - Not tested: live RustFS upload (browser `PUT`). Route guard branching has no automated test.
- [x] **2B** Shop settings, outlets CRUD & scoped taxonomy. `e7c5bb8`, `581123b`, `ef6f447`
  - Shared contracts: `e7c5bb8` (brand, model and scope param schemas).
  - Shop: `GET` and `PATCH /api/shop/settings` (PATCH OWNER only).
  - Outlets: `GET /api/outlets`, `GET /api/outlets/all`, `POST` and `PATCH /api/outlets` (OWNER only).
  - Taxonomy: `GET /api/taxonomy/categories?scope=REPAIR|POS` (public, nested brands and models).
  - Taxonomy admin: `GET /api/taxonomy/admin/categories`, plus CRUD for categories, scopes, brands and models (OWNER and OUTLET_MANAGER). Deactivate via `isActive`; no hard deletes.
  - Role choice for taxonomy writes (OWNER and OUTLET_MANAGER) was the builder's call, not a spec requirement.
  - Verified by `schema-test-runner`: `typecheck` 8/8, `lint` 8/8 clean, `bun test` 113 pass / 0 fail (11 new 2B tests).
  - Not verified: live browser flows. The spec's done criterion (Apple/Samsung/Xiaomi nested under `scope=REPAIR`) was not explicitly checked via `curl`.
  - Commits are local only and not pushed to origin.

## Phase 3 - Catalog & Atomic Multi-Branch Inventory

- [x] **3A** Unified catalog CRUD & barcode/SKU lookup. `c6dd816`, `399af54`
  - Shared: inventory item and per-outlet stock zod/v4 schemas (`c6dd816`). Nit: `const catalogItemBase =z.object({` in `packages/shared/src/schemas/catalog.ts` is missing a space (lint passed).
  - `modules/inventory/{service.ts,routes.ts,inventory-items.test.ts}`.
  - Routes: `GET` and `POST /api/inventory/items`, `PATCH /api/inventory/items/:id`. No `GET /items/:id`.
  - Writes need OWNER or OUTLET_MANAGER. Reads accept an admin session on the admin origin or an unlocked counter staff. Counter sees active items only.
  - `?barcode=` matches exact barcode or SKU. `?search=` is partial match. Stock is per outlet; `[]` when `trackStock=false`.
  - Create and enabling `trackStock` initialise 0-qty `outlet_stock` rows.
  - Errors: 409 `SKU_TAKEN` / `BARCODE_TAKEN`, 404 `ITEM_NOT_FOUND`.
  - Verified by `schema-test-runner`: `typecheck` 8/8, `lint` 8/8 clean, `bun test` 121 pass / 0 fail.
  - Not verified: live `curl` of the done criterion (exact barcode or SKU lookup).
  - Commits are local only and not pushed to origin.
- [x] **3B** Atomic `applyStockMovement` engine & transfers. `7e2c130`, `dafa5e9`, `16137fe`, `a9f6cd9`
  - Shared contracts: `7e2c130` (stock movement, transfer and adjust schemas).
  - Migration `0002`: `dafa5e9` makes `stock_movements` append-only via update trigger.
  - Engine: `modules/inventory/stock-engine.ts` and `serial-ops.ts` (re-exported from `service.ts`), in `16137fe`.
  - Lock order: `catalog_items` FOR SHARE, then `outlet_stock` FOR UPDATE (sorted), then `serialized_units` FOR UPDATE.
  - 409s: `INSUFFICIENT_STOCK`, `IMEI_TAKEN`, `UNIT_NOT_AVAILABLE`, `SERIALIZED_NEGATIVE_FORBIDDEN`, `OUTLET_INACTIVE`.
  - Negative stock only via owner override (`ownerOverride()`).
  - `updateItem` rejects flipping `trackStock` or `isSerialized` while stock exists (409 `ITEM_HAS_STOCK`).
  - Routes in `a9f6cd9`: `GET /api/inventory/stock`, `POST` stock-in, `POST` transfer, `POST` adjust, `GET` movements.
  - Adjust requires a manager PIN, verified outside the transaction. Managers act only on their own outlet for transfer, stock-in and adjust, and can read movements for all outlets.
  - Sold IMEI re-stock-in returns 409 `IMEI_TAKEN` (buyback deferred).
  - Seed still writes `outlet_stock` and `stock_movements` directly (accepted exception).
  - Verified by `schema-test-runner`: migrate OK (21 tables, trigger present), `db:seed` x3 idempotent, `typecheck` 8/8, `lint` clean, `bun test` 152 pass / 0 fail. Verification ran on the combined working tree; the split commits were not re-tested individually.
  - Not verified: live `curl` of the done criterion. The transfer criterion is covered only by the automated test. Docker CLI was unavailable, so the existing Postgres on `:5432` was used.
  - Commits are local only and not pushed to origin.

## Phase 4 - Repair Workbench, History & Unified POS

- [x] **4A** Customer upsert, repair intake & searchable history. `413a3c6`, `ebff2e5`, `6502658`
  - Shared: `packages/shared/src/schemas/repair.ts` (lookup, list and detail schemas, `413a3c6`).
  - `modules/repair/{service.ts,routes.ts,mapper.ts}` (`ebff2e5`): `GET /api/customers/lookup`, `POST /api/repairs`, `GET /api/repairs`, `GET /api/repairs/:id`.
  - Tests: `modules/repair/repair-intake.test.ts` (`6502658`) covers intake, idempotency and history queries.
  - Verification (reported by caller, not re-run here): `typecheck` and `lint` pass, `bun test` 162 pass / 0 fail, `drizzle-kit generate` reports no schema changes.
  - Commits are local only and not pushed to origin.
- [x] **4B** Counter & tech workbench (`/t/$techToken`) + public tracker (`/r/$trackingToken`). `c985680`, `fba6f1b`, `4c98142`, `82b8dbd`, `35185f6`
  - Shared: repair workbench and tech tracker schemas (`c985680`).
  - Tech session: cookie `baiki_tech_session`, path-scoped per token, `SameSite=Strict`, 8h (`fba6f1b`). IP rate limit and presigned GET URLs for repair photos (`fba6f1b`).
  - Counter workbench: status, items and photos under `/api/repairs/:id/*` (`4c98142`).
  - Public: `GET /api/public/repairs/:trackingToken` (safe fields only). Tech: `POST /api/public/tech-tickets/:techToken/unlock` and workbench routes (`82b8dbd`).
  - Tests: workbench, public tracker and tech unlock flows (`35185f6`).
  - Decisions:
    - Serialized PART items are unsupported on repairs in V1 (400 `SERIALIZED_PART_UNSUPPORTED`).
    - RETAIL items are rejected on repairs.
    - Item prices are frozen from the catalog at add time.
    - Items are locked once a ticket is `READY`.
  - Verification (reported by caller, not re-run here): `typecheck` 8/8, `lint` 0 warnings, `drizzle-kit generate` reports no schema changes, `db:seed` idempotent, `bun test` 181 pass / 0 fail (25 files).
  - Commits are local only and not pushed to origin.
- [x] **4C** Unified POS checkout, sales history & manager-PIN voids. `d762d15`, `b61cbd9`, `0955791`, `d1086aa`, `22c9c14`
  - Shared: sales checkout, void and history schemas and DTOs (`d762d15`, tests in `b61cbd9`).
  - `lib/sequence.ts` (`0955791`): numeric max plus advisory lock for `R-` and `S-` numbers. Fixes a text-compare numbering bug.
  - `modules/sales/`: `checkout-lines.ts`, `checkout.service.ts`, `void.service.ts`, `query.service.ts`, `mapper.ts`, `routes.ts` (`d1086aa`).
  - Routes: `POST /api/sales` (201 on create, 200 on `clientMutationId` replay), `GET /api/sales`, `GET /api/sales/:id`, `POST /api/sales/:id/void`.
  - Lock order: `repair_tickets`, then `catalog_items`, then `outlet_stock`, then `serialized_units`.
  - Manager PIN is verified before the transaction opens.
  - Stock: checkout uses `SALE` movements. Void restocks via `ADJUSTMENT` / `SALE_VOID` and reopens settled tickets to `READY`.
  - Serialized lines that fail are skipped fail-fast (409 on conflict).
  - V1 limits: `SPLIT` has no per-method breakdown. `PART` items are not sellable at POS.
  - Tests: checkout concurrency, voids and history flows (`22c9c14`).
  - Verification (run by `schema-test-runner`): `drizzle-kit generate` reports no changes, `migrate` OK, `db:seed` run twice idempotent, `typecheck` 8/8, `lint` 0 warnings, `bun test` 222 pass / 0 fail (30 files).
  - Not verified: live `curl` of the sales routes.

## Phase 5 - UI Primitives & Frontend Apps

- [x] **5A-Pre** Design system (shadcn/ui + AfixGadget theme) & atomic primitives in `packages/ui`. `2f2ead3`, `a51b621`, `a38df49`, `7280773`, `5c44829`, `b7b6c14`, `77c4ad5`
  - Deps: Tailwind v4, shadcn, `radix-ui`, vaul, cmdk, lucide, Outfit and Fira Code fonts (`2f2ead3`).
  - Theme tokens, `fieldVariants` and hooks (`a51b621`). Base shadcn components on the 48px control system (`a38df49`).
  - Layout, selection and domain primitives (`7280773`). Tailwind wired into admin, counter and tracker (`5c44829`). Counter home rebuilt on `@baiki/ui` (`b7b6c14`).
  - Oxlint: `react/only-export-components` off for `packages/ui/src/**` (`77c4ad5`).
  - Verification (caller-reported, not re-run here): `typecheck`, `lint`, `build` pass; `bun test` 222 pass, 0 fail (30 files).
  - Static checks clean: no raw hex or palette colours, hand-rolled controls or Next imports in `apps/*`, no `.tsx` over 200 lines.
  - Open items:
    - Dark/light render, 48px control height and 80mm print view not yet checked in a browser. Do this early in 5A.
    - Legacy repo missing, so `SignaturePad` was written fresh rather than extracted.
    - shadcn components hand-written to the new-york pattern (unified `radix-ui`, plus vaul and cmdk).
    - Theme has no green token, so "ok" status uses `chart-3`.
    - Receipt labels are English only.
    - Admin and counter JS chunks about 554 kB, over Vite's 500 kB advisory. Code-splitting is a candidate.
- [ ] **5A** Counter shell, shift lock, repair intake & history
  - Counter home is rebuilt on `@baiki/ui` (`b7b6c14`). No `CounterShell`, `PinLockOverlay`, `bind`, `intake`, or `repairs` yet.
  - No evidence yet of PWA (`vite-plugin-pwa`) or Dexie setup in `apps/counter`.
- [ ] **5B** Counter unified POS, sales history & Dexie outbox
  - Not started.
- [ ] **5C** Admin backoffice & tracker mobile SPA
  - Admin has `admin-home.tsx` scaffold only. Tracker has `repair-tracking-page.tsx` and `tech-workbench-page.tsx` scaffolds only.
- [ ] **5D** Deepsky CSV importer & production cutover
  - No `import-deepsky.ts`, `Dockerfile`, or `Caddyfile`.

## Next up

**5A - Counter shell, shift lock, repair intake & history (`apps/counter`).** Follow `docs/design-system.md` §1. First, check dark/light render, 48px controls and the 80mm print view in a browser.
Direct implementation (no `architect`): `builder`, `schema-test-runner`, `git-committer`, `progress-tracker`. Run `/clear` after the sub-phase.
