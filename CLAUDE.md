# CLAUDE.md — Baiki POS

Single-tenant POS, repair intake, serialized IMEI inventory and public repair tracking for **AfixGadget** (4 branches in
Terengganu, MYR). Bun + Turborepo monorepo.

| Path                  | What                                                              | Port  |
| :-------------------- | :---------------------------------------------------------------- | :---- |
| `apps/api`            | Elysia API, Better Auth at `/api/auth/*`, OpenAPI at `/openapi`   | 14000 |
| `apps/admin`          | Backoffice SPA (owner / outlet manager)                           | 14100 |
| `apps/counter`        | Offline-first counter PWA (POS, intake, records, PIN lock, outbox) | 14200 |
| `apps/tracker`        | Phone SPA: `/r/$trackingToken` (customer), `/t/$techToken` (tech) | 14300 |
| `packages/db`         | Drizzle schema, migrations, seeds                                 |       |
| `packages/shared`     | zod/v4 schemas, enums, money helpers, EN/MS i18n                  |       |
| `packages/api-client` | Eden Treaty client                                                |       |
| `packages/ui`         | shadcn/ui + Baiki primitives, theme                               |       |

## Commands

```sh
docker compose up -d                       # Postgres :5432, Adminer :8081, RustFS :9000 (podman on WSL)
bun run db:migrate && bun run db:seed      # demo: owner@afixgadget.my / Owner1234!, PINs 1111 owner, 2222 mgr, 3333 desk, 4444 tech
bun run dev
bun run typecheck && bun run lint && bun run test && bun run build
bun run test:e2e                           # also test:e2e:admin, test:e2e:tracker; needs dev running + demo seed
bun run db:generate                        # after a schema change, then db:migrate
```

## Invariants

1. One `shop_settings` row, no tenant ids. Operational data is partitioned by `outlet_id`.
2. `categories`/`brands`/`models` are device pickers only; sellable things are `catalog_items` (`RETAIL | PART | SERVICE`).
3. Stock moves only through `applyStockMovement(tx, …)` (`apps/api/src/modules/inventory/stock-engine.ts`) inside a transaction.
4. Money is integer sen. Prices are frozen onto line items; T&C onto `repair_tickets.tnc_snapshot`.
5. IDs are `Bun.randomUUIDv7()`; timestamps `timestamptz` UTC.
6. Auth: admin uses Better Auth; counter terminals are owner-bound (`baiki_terminal_outlet`) with 4-digit staff PINs
   (`baiki_staff_session`); tech links use a per-ticket `baiki_tech_session`. Every mutation records `outletId` and `staffId`.
7. Validate with zod/v4 schemas from `@baiki/shared`; the API's `type App` flows through `@baiki/api-client`. No `any`.
8. Enums are `UPPER_SNAKE_CASE`, defined in `packages/shared/src/enums.ts`; changing one needs a migration.
9. Never send `costPriceSen` to counter or public callers; tracker payloads never include `techToken`, `passcode` or PIN hashes.
10. Counter intake and checkout go through the Dexie outbox keyed by `clientMutationId` (idempotent replays). Server-only
    actions show an offline-disabled state. A Dexie schema change needs a new `version(n)` with an upgrade.
11. No WhatsApp API or job queues: handoff is a `wa.me` link, tracking is the receipt QR.

## Frontend

`docs/design-system.md` is the binding UI spec. The essentials:

- Controls come from `@baiki/ui`; no hand-rolled `<button>`/`<input>`/`<select>`, no raw colours (semantic tokens only).
- Controls are `h-(--control-h)` (48px); fields use `fieldVariants`. The E2E scripts measure both.
- Counter has no sidebar: one top bar (mode tabs, search, Records, staff menu). New features go into those slots.
- Touch first; dialogs become full-screen sheets under 768px.
- Every string goes through `t()`; keys in `packages/shared/src/i18n/{en,ms}/`, stored in sentence case.
- Components under 200 lines. Route files export only `Route`; pages in `src/pages/`, pieces in `src/components/`.

## Commits

Conventional Commits, header under 72 chars. Scopes: `monorepo db shared api-client ui api admin counter tracker auth
storage inventory repair sales infra deps`. Never stage `.env`.

Other docs: `docs/deployment.md` (production, `db:seed:prod`), `docs/backlog.md` (known gaps).
