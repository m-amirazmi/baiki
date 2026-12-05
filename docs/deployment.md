# Deployment runbook (Linode 2 GB, Singapore)

GitHub Actions does everything on push to `main`: test, build the two images, push them to GHCR, copy
`docker-compose.prod.yml` + `deploy/deploy.sh` to the VPS, migrate, restart, smoke test. The VPS never builds.

| Image                         | Contents                                                      |
| :---------------------------- | :------------------------------------------------------------ |
| `ghcr.io/m-amirazmi/baiki-api` | Bun + Elysia API (Dockerfile target `api`)                     |
| `ghcr.io/m-amirazmi/baiki-web` | Caddy + the admin/counter/tracker SPA builds (target `web`)    |

Stack on the VPS: postgres:16, rustfs, api, caddy. Only Caddy publishes ports (80, 443 tcp/udp).

| Host                                      | Serves                       |
| :---------------------------------------- | :--------------------------- |
| `api.afixgadget.merazmi.com`              | API (`/api/*`, `/openapi`)   |
| `admin.afixgadget.merazmi.com`            | Backoffice SPA               |
| `counter.afixgadget.merazmi.com`          | Counter PWA                  |
| `track.afixgadget.merazmi.com`            | Tracker SPA                  |
| `files.afixgadget.merazmi.com`            | RustFS S3 (presigned URLs)   |

`files.` is not in the original list but is required: the API signs photo upload/download URLs for `S3_ENDPOINT`, and
the browser must reach that host.

## 1. Cloudflare DNS

Create five **A** records under `merazmi.com` pointing at the Linode IPv4 address. Set each to **DNS only** (grey cloud).

- Caddy gets Let's Encrypt certificates itself, which needs the hosts to reach the VPS directly.
- Cloudflare's free certificate does not cover three-level names such as `counter.afixgadget.merazmi.com`, so the
  orange-cloud proxy would fail TLS unless you buy an Advanced Certificate. Turn it on later only if you need it.

## 2. Create the VPS (Linode)

1. Ubuntu 24.04 LTS, Linode 2 GB plan, Singapore region. Add an SSH key when creating it.
2. Optional: attach a Linode Cloud Firewall allowing 22, 80, 443 (tcp and udp).
3. Generate a deploy key on your machine (no passphrase, used only by CI):
   ```sh
   ssh-keygen -t ed25519 -f ~/.ssh/baiki_deploy -N "" -C baiki-ci-deploy
   ```
4. Bootstrap as root (`ssh root@<ip>`). Copy `deploy/bootstrap-vps.sh` over, then:
   ```sh
   DEPLOY_PUBLIC_KEY="$(cat ~/.ssh/baiki_deploy.pub)" bash bootstrap-vps.sh
   ```
   This creates the `deploy` user, installs Docker, adds 2 GB swap, and enables ufw (22, 80, 443). It does not change sshd.
5. Confirm `ssh -i ~/.ssh/baiki_deploy deploy@<ip>` works **before** you disable root or password logins in sshd.

## 3. GitHub configuration

Settings > Environments > New environment named `production` (add yourself as a required reviewer if you want a
manual gate). Add these environment secrets:

| Secret             | Value                                                                              |
| :----------------- | :--------------------------------------------------------------------------------- |
| `VPS_HOST`         | Linode IPv4                                                                        |
| `VPS_USER`         | `deploy`                                                                           |
| `VPS_SSH_KEY`      | Contents of `~/.ssh/baiki_deploy` (the private key)                                 |
| `VPS_KNOWN_HOSTS`  | Output of `ssh-keyscan -t ed25519 <ip>`. Check the fingerprint against the Linode console first. |

`GITHUB_TOKEN` pushes the images. Package visibility can stay private: the deploy job logs the VPS into GHCR with a
short-lived token and logs out again.

## 4. Production env file (on the VPS only)

```sh
ssh deploy@<ip>
cd /opt/baiki
nano .env.production        # paste from .env.production.example, then fill every change-me value
chmod 600 .env.production
```

Secrets: `openssl rand -base64 48`. Do not reuse a secret across variables. Keep `DATABASE_URL` host as `postgres`.
This file is never committed and never overwritten by a deploy.

## 5. First deploy

Push to `main` (or Actions > Deploy > Run workflow). The first run fails on the smoke test if the VPS has no env file yet,
so create it (step 4) first. Caddy requests certificates on the first request to each host, so give DNS a few minutes.

Then run once, on the VPS, with the seed for the first owner (creates the 4 outlets and one OWNER, no demo data):

Pin the tag from the deploy run, then reuse the helper:

```sh
export IMAGE_PREFIX=ghcr.io/m-amirazmi/baiki IMAGE_TAG=<sha-from-the-deploy-run>
dc() { docker compose --env-file .env.production -f docker-compose.prod.yml "$@"; }

dc run --rm -w /app/packages/db \
  -e SEED_OWNER_EMAIL=owner@example.com -e SEED_OWNER_PASSWORD='<12+ chars>' -e SEED_OWNER_PIN='<4 digits>' \
  api bun src/seed-production.ts
```

The PIN must not be a repeated digit or `1234`. The seed only inserts missing rows, so re-running it is safe. The demo seed
(`src/seed.ts`) refuses to run in production. Then add managers, front desk and technicians in the admin app, and import
stock with `src/scripts/import-deepsky.ts` (dry-run first, see the script header).

Review shop settings (receipt text, T&C) in `admin.afixgadget.merazmi.com`.

## 6. Smoke test

- `curl https://api.afixgadget.merazmi.com/api/health` returns `{"status":"ok"}`.
- Sign in at `https://admin.afixgadget.merazmi.com`, bind a terminal at `https://counter.afixgadget.merazmi.com/bind`,
  take one intake with a photo (exercises `files.` CORS), then open the receipt QR at
  `https://track.afixgadget.merazmi.com/r/<token>`.
- Cookies are `Secure` in production. CORS and Better Auth trusted origins come from `ADMIN_ORIGIN`, `COUNTER_ORIGIN`
  and `TRACKER_ORIGIN` in `.env.production`.
- If photo uploads fail, check the API log for `[storage] Could not set CORS`. Public read of the `baiki-assets` bucket
  needs an anonymous-read policy (not automated).

## 7. Updates and rollback

Every push to `main` deploys. Before a release that adds migrations, back up (section 8).

Rollback to an earlier commit: run the deploy with that SHA by hand on the VPS:

```sh
cd /opt/baiki
export IMAGE_PREFIX=ghcr.io/m-amirazmi/baiki IMAGE_TAG=<older-sha>
echo "<github-token>" | docker login ghcr.io -u m-amirazmi --password-stdin
docker compose --env-file .env.production -f docker-compose.prod.yml pull
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --wait
```

Migrations are forward-only. If the release you are rolling back from added one, restore the pre-migration dump first.

Counter terminals pick up a new PWA build on next load (`sw.js` and `index.html` are never cached).

## 8. Backups (not configured)

No block-storage or backup plan is on this VPS. Everything lives on the single disk: the `pgdata` and `rustfs_data`
volumes and `.env.production`. Without an off-server copy a disk failure loses the data. A minimal option is a nightly dump
copied off the VPS:

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > backup-$(date +%F).dump
```

Also keep `.env.production` somewhere safe. Losing `COOKIE_SECRET` only logs terminals out. Losing `BETTER_AUTH_SECRET`
invalidates sessions. Restore into an empty DB with `pg_restore --clean --if-exists`.

## Verification status

Verified locally: migrate, seed, typecheck, lint, tests (279 API tests) and the `api` and `web` image builds with podman.
Not yet verified: the GitHub Actions workflows, a real VPS deploy, and the migrate step inside the api image against a
live database. `bootstrap-vps.sh` has not run on a real server.
