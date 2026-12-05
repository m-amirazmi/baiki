# Deployment runbook (single Singapore VPS)

Stack: `docker-compose.prod.yml` = postgres:16-alpine, rustfs, `api` (Dockerfile target `api`), `caddy` (Dockerfile target `web`).
Caddy serves the three SPA builds from `/srv/{admin,counter,tracker}` baked into the image, so there is no separate static
container. Because Vite inlines `VITE_*` at build time, the `caddy` image is per environment: rebuild it when URLs change.

Hostnames (see `Caddyfile`): `api.`, `admin.`, `pos.`, `track.`, and `files.afixgadget.my` (RustFS S3). `files.` is required
because the API signs presigned PUT/GET URLs for `S3_ENDPOINT`, which the browser must be able to reach.

## 1. DNS and server

1. Point A/AAAA records for the five hostnames above at the VPS. Open ports 80, 443/tcp and 443/udp.
2. Install Docker + the compose plugin.
3. `cp .env.production.example .env.production` and fill every `change-me` / `replace-with` value
   (`openssl rand -base64 48` for secrets). Keep `DATABASE_URL` host as `postgres`. `.env.production` is git-ignored.

## 2. Build and start

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Caddy obtains TLS certificates automatically on first request once DNS resolves. The API creates the S3 bucket on startup
(`ensureBucket`). Helper alias for the commands below:

```sh
dc() { docker compose --env-file .env.production -f docker-compose.prod.yml "$@"; }
```

## 3. Migrate and first-time seed

```sh
dc run --rm -w /app/packages/db api bunx drizzle-kit migrate
```

Seeding: `packages/db/src/seed.ts` has no production mode. It always upserts the demo staff (owner `owner@afixgadget.my` /
`Owner1234!`, PINs `1111`-`4444`), starter taxonomy and sample catalog stock. It is idempotent and does create the 4
outlets and shop settings, and the importer needs an OWNER to exist, so for the first deploy:

```sh
dc run --rm -w /app/packages/db api bun src/seed.ts
```

then, before opening to staff, in the admin app: change the owner password, set real PINs, deactivate or edit the demo
manager/frontdesk/technician accounts, and remove the sample catalog items. Known gap: a `SEED_MODE=production`
(outlets + settings + owner only) is not implemented.

Also set the owner email via admin if it should not stay `owner@afixgadget.my`, and review shop settings (receipt text,
T&C) in `admin.afixgadget.my`.

## 4. Import Deepsky CSV per outlet

Put exports in `./imports/` on the host (one per branch, e.g. `kt-hq.csv`). Always dry-run first:

```sh
dc run --rm -v "$PWD/imports:/imports:ro" api bun src/scripts/import-deepsky.ts --file /imports/kt-hq.csv --outlet KT-HQ --dry-run
dc run --rm -v "$PWD/imports:/imports:ro" api bun src/scripts/import-deepsky.ts --file /imports/kt-hq.csv --outlet KT-HQ
```

Outlet codes: `KT-HQ`, `DGN`, `KMM`, `BSU`. Expected columns and aliases are documented at the top of
`apps/api/src/scripts/import-deepsky.ts` (a sample is in `apps/api/src/scripts/__fixtures__/deepsky-sample.csv`). Items are
matched by SKU then barcode; stock at the chosen outlet is set to the CSV quantity (ledger rows with reason
"Deepsky import"). Re-running the same file changes nothing. Invalid rows are listed and skipped. Create categories in
admin first if you want the CSV `category` column linked (unmatched names are left unset).

Local dev equivalent: `bun run import:deepsky -- --file /abs/path.csv --outlet KT-HQ --dry-run` (use an absolute path; the
script runs from `apps/api`).

## 5. Smoke test

- `curl https://api.afixgadget.my/api/health` returns `{"status":"ok"}`.
- Sign in at `https://admin.afixgadget.my`, bind a terminal at `https://pos.afixgadget.my/bind`, do one intake with a photo
  (exercises `files.afixgadget.my` CORS) and open the receipt QR at `https://track.afixgadget.my/r/<token>`.
- Cookies are `Secure` when `NODE_ENV=production` (`apps/api/src/lib/cookies.ts`, Better Auth `useSecureCookies`). CORS and
  Better Auth trusted origins come from `ADMIN_ORIGIN` / `COUNTER_ORIGIN` / `TRACKER_ORIGIN`.
- RustFS CORS: `RUSTFS_CORS_ALLOWED_ORIGINS` is set in compose; confirm against your RustFS version. If photo PUTs fail with a
  CORS error, set bucket CORS for the three origins via the S3 API. Public read of `VITE_STORAGE_PUBLIC_URL` objects also
  needs an anonymous-read bucket policy (not automated).

## 6. Backups

```sh
dc exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > backup-$(date +%F).dump
```

Run nightly from cron and copy off the VPS. Restore into an empty DB:
`dc exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < backup.dump`.
Also back up the `rustfs_data` volume (photos) and `.env.production` (losing `COOKIE_SECRET` only logs terminals out;
losing `BETTER_AUTH_SECRET` invalidates sessions).

## 7. Updates and rollback

Update: `git pull && dc up -d --build`, then run the migrate command if the release added migrations. Take a `pg_dump`
before migrating. Counter terminals pick up a new PWA build on next load (`sw.js` and `index.html` are never cached).

Rollback: `git checkout <previous-tag> && dc up -d --build`. Migrations are forward-only; if a release added one, restore
the pre-migration dump (`pg_restore` above) before starting the older code.

## Verification status

The Dockerfile, Caddyfile and compose file were written without Docker available on the authoring machine and have not been
built or run. `turbo prune @baiki/api --docker` and `bun install --frozen-lockfile` on the pruned output were verified
locally.
