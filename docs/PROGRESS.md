# Baiki POS Build Progress

Source of truth for phases: `CLAUDE.md` section 7. Last updated: 2026-12-05, HEAD `03863de`. Phases 0 to 4 (backend, shared contracts, Eden types), Phase 5A-Pre (design system and primitives), Phase 5A (counter shell, shift lock, intake, history), Phase 5A.1 (counter hardening and E2E), Phase 5A.2 (EN/MS i18n), Phase 5A.3 (offline-safe tracking QR), Phase 5B (counter POS, sales and outbox) Phase 5C (admin backoffice and tracker SPA) and Phase 5D (Deepsky importer and production config) are complete. All CLAUDE.md sub-phases now have code. Per the caller, `HEAD` equals `origin/dev`.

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
  - Open items (triaged 2026-12-05):
    - ~~Dark/light render and 48px controls not checked in a browser~~. Done by the Playwright visual check (see 5A). The 80mm print view moves to **5A.1**.
    - `SignaturePad` was written fresh because the legacy repo was not found. The repo is actually at `../afixgadget-baiki/` (the `CLAUDE.md` path is now corrected). **5A.1** compares the pad against the legacy `signature-pad.tsx`, and **5A.2** extracts `language.tsx`.
    - shadcn components hand-written to the new-york pattern. Closed: no action needed.
    - Theme has no green token, so "ok" status uses `chart-3`. Moves to **5A.1** (`--success` token).
    - Receipt labels are English only. Moves to **5A.2**.
    - Admin and counter JS chunks about 554 kB. `autoCodeSplitting` is already on; vendor `manualChunks` moves to **5A.1**.
- [x] **5A** Counter shell, shift lock, repair intake & history (`apps/counter`). `4d0c956`, `33bb183`, `821c4a5`, `158d70c`, `ea259f2`, `05761fc`, `6de42d8`
  - Shared and API: optional `assignedTechId` on intake, validated as an active same-outlet technician (400 `INVALID_TECHNICIAN`). `GET /api/counter/technicians` behind `counterAuth` (`4d0c956`, `33bb183`).
  - PWA via `vite-plugin-pwa` with precache and manifest. Icons are placeholders (`158d70c`).
  - Dexie cache (outlets, taxonomy, shop settings, technicians, auth state) and outbox with ordered replay, `QUEUED/SYNCING/SYNCED/FAILED` and retry. TanStack Query `networkMode: "offlineFirst"` (`ea259f2`).
  - `CounterShell`, `PinLockOverlay` (offline-disabled), `bind` screen with local terminal name (`05761fc`).
  - 6-step intake through the outbox. Offline receipts show `PENDING SYNC` with `LOCAL-xxxxxx` number. Repairs history table, detail drawer and WhatsApp handoff modal (`6de42d8`). Phone drawer fix (`821c4a5`).
  - Verification (reported by caller, not re-run here): `typecheck` 8/8, `build` 4/4, `lint` 0 warnings and 0 errors, `bun test` 222 pass / 0 fail (30 files), `drizzle-kit generate` no changes. Static checks clean. Largest `.tsx` is 155 lines.
  - Playwright visual check (2026-12-05, `scripts/visual-check.ts`, headless Chromium):
    - Bind → PIN `3333` → `/`, `/intake` and `/repairs` work in dark and light at 390/820/1440px, with 0 console errors.
    - Every button, input and select measures 48px; only the device tiles are larger (74px). One field surface per theme (dark `rgb(20,20,23)`, light white).
    - Found and fixed (uncommitted): Eden coerced ISO date strings to `Date` at runtime, so zod parsing in the Dexie cache failed and a fresh terminal's bind form never loaded. Fixed with `parseDate: false` in `packages/api-client`.
  - Open items (triaged 2026-12-05):
    - Not yet browser-verified: the full intake flow, 80mm print, WhatsApp handoff, offline outbox replay and PWA install. Moves to **5A.1**.
    - No EN/MS i18n. Moves to **5A.2**.
    - ~~Offline receipt QR points to `/r/pending` until sync~~. Resolved in **5A.3**. WhatsApp handoff stays disabled until sync: `techToken` is server-only.
    - Bind diagonal panel, category/brand images, `1 brands` plural, phone header badge truncation and placeholder PWA icons move to **5A.1**. Real icons need an owner-supplied logo.
    - No tests for `GET /api/counter/technicians` or `assignedTechId`. Moves to **5A.1**.
    - Closed, no action:
      - Terminal name is local-only, because a server-side name needs a table outside the 21-table schema.
      - The repairs list is online-only, which the spec does not require; 5B caches ready repairs.
      - The technician picker lists `TECHNICIAN` staff only, which matches the spec.
    - `/` still shows the old outlets page. **5B** replaces it.
    - Commit trailer used `Claude Haiku 5.5` instead of Opus 5.5. History not rewritten.
- [x] **5A.1** Counter hardening & Playwright E2E verification. `e29025c`, `1abd348`, `89d50cd`, `a49866d`, `e2724ec`, `14ef743`, `28af374`
  - E2E: `scripts/e2e.ts` and `scripts/lib/browser.ts`, exposed as root `test:e2e` (and `visual-check`). Covers bind, PIN `3333`, 6-step intake, 80mm receipt (PDF at 80mm, screenshot, QR), history, detail drawer, `wa.me` handoff to `/t/<techToken>`, offline intake (`QUEUED`, `PENDING SYNC`) and reconnect replay to `SYNCED`, returning-customer autofill. Dark/light at 390/820/1440 assert 48px controls and one field surface. Output in `scripts/.out` (gitignored).
  - Service worker and manifest checks run only with `E2E_REQUIRE_SW=1` against a `vite preview` build on `:14200`. On the dev server they WARN and skip.
  - Tests: `apps/api/src/modules/repair/counter-technicians.test.ts` (`e2724ec`) covers `GET /api/counter/technicians` and `INVALID_TECHNICIAN`.
  - `--success` / `--success-foreground` tokens in `globals.css` and `docs/design-system.md` (`1abd348`).
  - UI fixes: plural subtitles, branch badge kept on phone header, bind diagonal panel, taxonomy images on `SelectableTile` with icon fallback (`89d50cd`, `1abd348`).
  - Vendor chunk split in counter, admin and tracker (`a49866d`). Largest chunk 431 kB, no warnings.
  - Branding: manifest icons incl. maskable, `favicon-64`, `apple-touch-icon`, `favicon.svg` removed, `BrandLogo` on bind, PIN and receipt (`89d50cd`, `1abd348`).
  - SignaturePad ported from legacy: devicePixelRatio, pointer capture, resize redraw, empty detection (`1abd348`).
  - Fix: `parseDate: false` in api-client (`e29025c`). Customer lookup no longer caches "not found" for 60s.
  - Verification (caller re-ran, not re-run here): `drizzle-kit generate` no changes; `typecheck` 8/8; `lint` 0 warnings and 0 errors; `bun test` 228 pass / 0 fail (31 files); `build` 4/4 with no chunk warnings; `test:e2e` passed against dev servers; SW variant passed against preview build (builder-reported).
  - Open items:
    - `scripts/` is not covered by `typecheck`.
    - E2E leaves `E2E…` tickets and customers in the DB.
    - Admin and tracker react chunk is 431 kB, near the 500 kB limit.
    - Unconfirmed: whether TanStack Query resumes cleanly right after a real offline-to-online transition.
    - ~~Offline receipt QR still points to `/r/pending`~~. Resolved in **5A.3**.
  - Chromium is installed locally; on WSL it needs `libnss3 libnspr4 libasound2t64`.
  - Branding assets: `packages/ui/src/assets/brand/afixgadget-logo{,-black,-white}.png` (owner logo, trimmed).
- [x] **5A.2** EN/MS i18n (`packages/shared` dictionary, `useT`, counter strings, receipt labels). `14e7a59`, `d087396`, `c610994`, `e39ac23`, `0935493`, `c529ec3`
  - Shared: typed dictionary in `packages/shared/src/i18n/` (`en.ts` key source, `ms.ts` typed `Record<keyof typeof en, string>`), `t()` with `{name}` interpolation, `tn()` plurals, `MS_NEEDS_REVIEW` (`i18n/review.ts`). 211 keys. Key and placeholder parity tests in `i18n.test.ts`.
  - UI: `I18nProvider` and `useT()` in `packages/ui` (`baiki-locale` in localStorage, default EN, sets `<html lang>`). `LocaleToggle` in the sidebar footer. Primitives routed through `t()`.
  - Counter: every visible string, including the wa.me message and the 80mm receipt, goes through `t()`. Admin and tracker are wrapped in `I18nProvider` only.
  - E2E: `E2E_LOCALE=EN|MS` and root `test:e2e:all`. Covers toggle, `<html lang>` and persistence after reload.
  - Verification (caller-reported, not re-run here): `typecheck` 8/8, `lint` 0 warnings and 0 errors, `bun test` 237 pass / 0 fail (32 files), `build` 4/4 with no chunk warnings, `test:e2e` passed in EN and MS (builder-reported).
  - Open items:
    - 175 of 211 MS strings are in `MS_NEEDS_REVIEW` and need native BM review. Least certain: `status.IN_REPAIR`, `status.READY`, `status.VOIDED`, `role.FRONTDESK`, `payment.SPLIT`, `payment.QR_DUITNOW`, `receipt.subtotal`/`tendered`/`change`, `pin.backspace`, `handoff.message*`, `intake.assignTechnician`/`unassignedHint`, `bind.titleLine1`/`2`, outbox terms.
    - Non-component error strings are still English: `ApiRequestError` messages in `apps/counter/src/lib/api-error.ts`, server PIN error text, "Failed to fetch outlets". Could be keyed on `ApiRequestError.code`.
    - Static strings not translated: `index.html` title, PWA manifest name, logo alt text.
    - `scripts/` is not covered by typecheck, and it imports the shared i18n files by relative path.
    - E2E locale toggle is exercised at desktop width only.
    - Admin and tracker scaffold strings are not translated (wrap only).
- [x] **5A.3** Offline-safe repair tracking QR (architect-gated). `45f46c6`, `7e2efb3`, `4bff8c7`, `ce1a423`, `f4db05c`
  - Shared: `packages/shared/src/tokens.ts` with `REPAIR_TOKEN_REGEX` (32-char base64url, 192 bits), `generateRepairToken()` (browser and Bun), `clientTrackingTokenSchema` (rejects tokens with fewer than 12 distinct chars), `TRACKING_TOKEN_CONFLICT`. `createRepairSchema` takes an optional `trackingToken`. `techToken` stays server-only.
  - i18n: `track.*` namespace (MS flagged for native review). `intake.savedOnDevice` updated, `intake.reprintRequired` added.
  - API: `POST /api/repairs` accepts the client token. Replay by `clientMutationId` wins (200 with stored token). A unique violation on either constraint re-checks replay first, else `409 TRACKING_TOKEN_CONFLICT`. Error responses send `cache-control: no-store`. Public unknown token stays `404 REPAIR_NOT_FOUND`, malformed `400`. If a server-generated tracking token hits the unique index, the server retries once with a fresh token (`insertWithServerTokenRetry` in `repair/service.ts`). A concurrency test covers 5 posts sharing one client token: one 201, four 409 `TRACKING_TOKEN_CONFLICT`, one row.
  - Counter: token generated at intake, before print. Receipt QR uses it online and offline. `/r/pending` removed. Dexie `version(2)` adds `reprintRequired` and backfills tokens on unsynced rows. `apps/counter/src/lib/outbox-policy.ts` (pure `classifyReplayError` and `needsReprint`, 5 tests in `outbox-policy.test.ts`) regenerates the token on 409 up to `MAX_TOKEN_REGENERATIONS = 3`, tracked in the optional Dexie field `tokenRegenerations`. After that the row moves to FAILED. The outbox shows a `reprint-required` notice. `apps/counter` now has a `test` script.
  - Tracker: `repair-tracking-page.tsx` with invalid (local regex, no fetch), loading, syncing (polls every 15s, "Check again"), error and found states. Polling stops after a 10-minute window and shows `track.syncingStale` (EN/MS). Full layout remains in 5C.
  - Verification (run 2026-12-05 by `schema-test-runner`, not re-run here): `db:migrate` ok; `db:seed` ran twice idempotently; `typecheck` 8/8; `lint` clean (run with `--force`); root `bun test` 255 pass / 0 fail (35 files); `apps/counter` `bun test` 5 pass. Earlier caller report, not re-run: `build` 4/4 with no chunk warnings; `test:e2e:all` passed in EN and MS. `test:e2e` needs the tracker on `:14300`.
  - Open items:
    - Reprint notice uses `border-primary` because no warning token exists.
    - New MS strings need native review.
    - E2E service worker and manifest checks only warn on the dev server. They need `vite preview` and `E2E_REQUIRE_SW=1`.
    - Per-commit builds were not verified individually.
- [x] **5B** Counter unified POS, sales history & Dexie outbox. `75da867`, `6128831`, `6770ee2`, `989f2ca`, `fb1fc2f`, `083a3ea`
  - API: `GET /api/counter/catalog` (counterAuth, active RETAIL and SERVICE, terminal outlet qty, no `costPriceSen`, cap 10k). `GET /api/inventory/units` (IN_STOCK at terminal outlet, by `itemId` or exact IMEI). `POST /api/auth/manager-pin/verify` (200, 403 `INVALID_MANAGER_PIN`, 429 `PIN_LOCKED`). `expectedTotalSen` on checkout returns 409 `PRICE_CHANGED`. Replay by `clientMutationId` wins.
  - Shared: catalog, auth and sales schemas (`75da867`). i18n `pos.*` and `sales.*`, `apiError.*` keys. New MS strings flagged for review.
  - UI: `SaleReceiptLine.detail` (IMEI or ticket number) on the receipt (`6770ee2`).
  - Counter: POS page (catalog grid, cross-branch drawer, serial picker, ready repairs modal, cart panel, discount with manager PIN, payment, 80mm receipt). Sales page (on-device pending list, history, detail drawer, reprint, void with manager PIN). `counter-home.tsx` removed.
  - Dexie `version(3)` (catalog, readyRepairs, outbox kind, staffId, errorCode). `SALE` outbox entries replay as the cashier who made them (`989f2ca`). Pure cart reducer `pos-cart.ts`. Offline receipts use `LOCAL-S-xxxxxx` with `PENDING SYNC`. Discounts and serialized items are online-only.
  - E2E: `scripts/e2e.ts` covers the ready repair, barcode scan, mixed cart with receipt PDF, discount PIN, history and void, and offline checkout to `SYNCED` (`083a3ea`). Visual check covers `/` and `/sales`.
  - Verification (caller-reported 2026-12-05, not re-run here): `drizzle-kit generate` no changes; `db:migrate` ok; `db:seed` idempotent; `typecheck` 8/8; `lint` 0 warnings and 0 errors; root `bun test` 292 pass / 0 fail (40 files); `apps/counter` `bun test` 27 pass / 0 fail; `build` 4/4 with no chunk warnings; `test:e2e:all` passed in EN and MS (builder-reported).
  - Open items:
    - Dexie v3 upgrade was tested only on a fresh profile, not from real v2 data.
    - FAILED sales cannot be dismissed (paid sales). Deferred.
    - Catalog over 10k items needs paging.
    - `GET /api/inventory/items` still exposes `costPriceSen` to FRONTDESK.
    - Service worker and manifest E2E checks only warn on the dev server.
    - Per-commit builds were not verified individually.
    - New MS strings need native review.
- [x] **5C** Admin backoffice (`apps/admin`) & tracker mobile SPA (`apps/tracker`). `963b5c6`, `6fda627`, `209bfba`, `7dcfddc`
  - API: `GET /api/admin/me`, `GET /api/inventory/admin/units` (outlet-scope enforced), optional `isActive` on taxonomy tree nodes. 5 tests in `modules/admin/admin-routes.test.ts` (`963b5c6`).
  - UI: `PhotoUploader` stage and capture made optional (`6fda627`).
  - Admin (`209bfba`): login (`/login`, `_app` `beforeLoad` guard, global 401 handler); inventory stock matrix, ledger, stock-in, transfer, adjustment (manager PIN, owner allow-negative); catalog item form and `TaxonomyManager`; staff table and form; settings with outlets and shop settings (read-only for managers). About 190 admin i18n keys.
  - Tracker (`7dcfddc`): `/r/$trackingToken` with status stepper, cost breakdown, photo gallery, timeline and shop info. `/t/$techToken` PinPad unlock with 401, 429 and 409 handling, and a workbench with status actions, notes, photos, items and catalog picker. About 60 `track`/`tech` i18n keys. No API changes.
  - Verification (caller-reported 2026-12-05 by `schema-test-runner`, not re-run here): `drizzle-kit generate` no changes; `migrate` ok; `db:seed` idempotent x2; `typecheck` 8/8; `lint` 0 warnings and 0 errors; `bun test` 300 pass / 0 fail (42 files); `build` 4/4 with no chunk warnings (largest react chunk 430.9 kB).
  - Open items:
    - No browser or Playwright check of admin or tracker. The Done Criteria "pass end-to-end flows" is not evidenced. Unchecked: Better Auth cookie round-trip from `:14100`, tech cookie `SameSite=Strict` from `:14300`, and 48px and dark/light visuals.
    - Admin item pickers use an unpaged item list.
    - No UI to restock `DEFECTIVE` serials. No password reset flow. No tech cancel.
    - Staff at inactive outlets show "-".
    - `ResponsiveModal`, `ThemeToggle` and `OfflineNotice` are duplicated between counter and admin. Candidates for `@baiki/ui`.
    - Tracker is online-only. Photos depend on RustFS being reachable from phones.
    - All new MS strings need native review.
    - Per-commit builds were not verified individually.
- [x] **5D** Deepsky CSV importer & production cutover (config). `38d488c`, `53d2a78`, `03863de`
  - Importer: `apps/api/src/scripts/import-deepsky.ts` (`bun run import:deepsky -- --file <abs path> --outlet <code> [--dry-run]`), with `deepsky-import.ts`, `deepsky-columns.ts`, `csv.ts`, `deepsky.test.ts` and `__fixtures__/deepsky-sample.csv`. Upserts by SKU then barcode, one transaction per row, stock via `applyStockMovement`, idempotent on re-run. Categories matched by name only.
  - Infra: `Dockerfile` (`api` and `web` targets), `Caddyfile` (api, admin, pos, track, files), `docker-compose.prod.yml`, `.env.production.example`, `.dockerignore`, `docs/deployment.md` runbook.
  - Verification (caller-reported 2026-12-05, not re-run here): `drizzle-kit generate` no changes; `migrate` ok; `db:seed` idempotent x2; `typecheck` 8/8; `lint` 0 warnings and 0 errors; root `bun test` 309 pass / 0 fail (43 files); `build` 4/4 with no chunk warnings. Importer dry-run on fixture: 4 created, 3 movements, 1 skipped (invalid price).
  - Open items:
    - Docker is not installed on the dev machine. Dockerfile, compose and Caddyfile have never been built or run.
    - Seed has no production mode. It always creates demo staff and PINs. The runbook says to seed, then change credentials and delete demo data.
    - `RUSTFS_CORS_ALLOWED_ORIGINS` variable name unverified. Anonymous-read bucket policy not automated.
    - Migrations are run manually.
    - Deepsky column mapping is a guess (no real export sample). Validate against a real export.
    - Seeded taxonomy has no Accessories or Parts categories.
    - Per-commit builds not verified individually.

## Next up

**All phases complete (0A to 5D).** No sub-phase is next, so `architect` is not needed.

Remaining pre-cutover tasks:
1. Docker build and staging deploy (`Dockerfile`, `docker-compose.prod.yml`, `Caddyfile`).
2. Admin and tracker E2E checks (5C open items: Better Auth cookies from `:14100`, tech cookie `SameSite=Strict` from `:14300`, 48px and dark/light visuals).
3. Validate the Deepsky column mapping with a real CSV export.
4. Production seed mode (no demo staff or PINs).
5. Native review of the MS strings (flagged in 5A.2, 5B and 5C).
