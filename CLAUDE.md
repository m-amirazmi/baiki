# CLAUDE.md — Baiki POS

Single-tenant POS, repair intake, serialized IMEI inventory and public repair tracking for **AfixGadget** (4 branches in
Terengganu, currency MYR). Bun + Turborepo monorepo. The build plan (phases 0A to 5D) is complete; see git history for
how it got here and `docs/backlog.md` for known gaps.

## Layout and ports

| Path                  | What                                                                  | Port  |
| :-------------------- | :-------------------------------------------------------------------- | :---- |
| `apps/api`            | Bun + Elysia API, Better Auth at `/api/auth/*`, OpenAPI at `/openapi` | 14000 |
| `apps/admin`          | Backoffice SPA (owner / outlet manager)                               | 14100 |
| `apps/counter`        | Offline-first counter PWA (POS, intake, history, PIN lock, outbox)    | 14200 |
| `apps/tracker`        | Phone SPA: `/r/$trackingToken` (customer), `/t/$techToken` (tech)     | 14300 |
| `packages/db`         | Drizzle schema, migrations, seeds                                     |       |
| `packages/shared`     | zod/v4 schemas, enums, `formatSen`/`parseSen`, EN/MS dictionary       |       |
| `packages/api-client` | Eden Treaty client (`createApiClient`)                                |       |
| `packages/ui`         | shadcn/ui (`components/ui/`), Baiki primitives (`components/`), theme |       |

Postgres 16 `:5432`, Adminer `:8081`, RustFS (S3) `:9000` / console `:9001` via `docker-compose.yml`.

## Commands

```sh
docker compose up -d                       # Postgres, Adminer, RustFS
bun run db:migrate && bun run db:seed      # demo data: owner@afixgadget.my / Owner1234!, PINs 1111-4444
bun run dev                                # all 4 apps
bun run typecheck && bun run lint && bun run test && bun run build
bun run test:e2e                           # counter flow (Playwright); also test:e2e:admin, test:e2e:tracker
bun run db:generate                        # after a schema change, then db:migrate
```

API tests and the E2E scripts need Postgres with the demo seed; E2E also needs `bun run dev` running. E2E screenshots go
to `scripts/.out/`. Demo PINs: 1111 owner, 2222 KT manager, 3333 KT front desk, 4444 KT technician.
`bun run db:seed:prod` is the production first-run seed (see `docs/deployment.md`); the demo seed refuses `NODE_ENV=production`.

## Invariants (do not break)

1. **Single tenant, multi-branch.** One `shop_settings` row. No `tenant_id`/`shop_id`. Operational data is partitioned by `outlet_id`.
2. **Taxonomy is not catalog.** `categories`/`brands`/`models` are device pickers with no price or stock. Sellable things live in `catalog_items` (`RETAIL | PART | SERVICE`).
3. **Stock only moves through `applyStockMovement(tx, …)`** (`apps/api/src/modules/inventory/stock-engine.ts`) inside `db.transaction()`. It locks `outlet_stock`, writes an immutable `stock_movements` row and returns `409` on negative stock unless an owner override is passed.
4. **Money is integer sen** (`15000` = RM 150.00), never floats. Prices are frozen onto `sale_items`/`repair_ticket_items`; T&C is frozen onto `repair_tickets.tnc_snapshot` at intake.
5. **IDs are `Bun.randomUUIDv7()`**, timestamps are `timestamptz` in UTC.
6. **Two auth layers.** Admin uses Better Auth sessions. Counter terminals are bound by an owner (`baiki_terminal_outlet` cookie), and staff switch with a 4-digit Argon2id PIN (`baiki_staff_session`). Tech links use a per-ticket, path-scoped `baiki_tech_session`. Every mutation records `outletId` and `staffId`.
7. **Types end to end.** Validate with zod/v4 schemas from `@baiki/shared`; `apps/api` exports `type App`, consumed through `@baiki/api-client`. No `any`.
8. **Enums are `UPPER_SNAKE_CASE`** everywhere (TS, `pgEnum`, seeds, payloads), defined in `packages/shared/src/enums.ts`. Changing one needs a migration.
9. **Cost price is backoffice-only.** Never send `costPriceSen` to counter or public callers. Public tracker payloads never include `techToken`, `passcode` or PIN hashes.
10. **Offline counter.** Intake and checkout go through the Dexie outbox keyed by `clientMutationId` (server replays are idempotent). Server-only actions (PIN unlock, manager PIN, voids, cross-branch stock) show an offline-disabled state. A Dexie schema change needs a new `version(n)` with an upgrade (covered by `apps/counter/src/lib/db-upgrade.test.ts`).
11. **No WhatsApp API or job queues.** Handoff is a `wa.me` deep link; customers track via the receipt QR with no login.

## Frontend rules

`docs/design-system.md` is the binding UI spec. In short:

- Import controls from `@baiki/ui`; never hand-roll `<button>`, `<input>` or `<select>` in `apps/*`.
- Semantic tokens only (`bg-primary`, `bg-field`, `text-muted-foreground`, …). No raw hex or Tailwind palette colours in `apps/*`.
- Every control is `h-(--control-h)` (48px). Exceptions: one `xl` (56px) CTA per screen, PinPad keys (≥ 64px), photo thumbnails, and the counter top bar (40px `--nav-control-h`). Every field uses `fieldVariants` (one field surface). The E2E scripts measure both.
- Counter has no sidebar: one compact top bar (mode tabs, global search, Records, staff menu). The Repair tab opens on intake, with the repair list second. New counter features go into one of those slots, not a new nav entry (`docs/design-system.md` 1.1).
- Touch first: ≥ 48px targets, no hover-only affordances, dialogs become full-screen sheets under 768px.
- Every visible string goes through `t()` (`useT()`); keys live in `packages/shared/src/i18n/en/*.ts`, with MS in `ms/`. Store sentence case; uppercase comes from CSS.
- Components stay small (< 200 lines). TanStack Router route files export only `Route`; pages live in `src/pages/`, pieces in `src/components/`.
- No Next.js imports.

## Commits

Conventional Commits: `<type>(<scope>): <imperative summary>` (header under 72 chars). Types: `feat fix refactor test docs chore build perf style`. Scopes: `monorepo db shared api-client ui api admin counter tracker auth storage inventory repair sales infra deps`. Never stage `.env`.

## Subagents

`.claude/agents/`: `schema-test-runner` (haiku) runs migrations, seeds and the verification gates; `git-committer` (haiku)
makes Conventional Commits and pushes.

## Docs

- `docs/design-system.md`: UI spec and theme tokens.
- `docs/deployment.md`: production runbook.
- `docs/backlog.md`: known gaps.
- `docs/plans/`: in-flight feature plans, split into one-session workstreams.
