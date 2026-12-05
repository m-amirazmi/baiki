# Baiki POS

Point of sale, repair intake, serialized inventory and public repair tracking for AfixGadget's four branches.

```sh
cp .env.example .env
docker compose up -d
bun install
bun run db:migrate && bun run db:seed
bun run dev
```

| App     | URL                    |
| :------ | :--------------------- |
| API     | http://localhost:14000 |
| Admin   | http://localhost:14100 |
| Counter | http://localhost:14200 |
| Tracker | http://localhost:14300 |

Demo sign-in: `owner@afixgadget.my` / `Owner1234!`. Counter PINs: 1111 owner, 2222 manager, 3333 front desk, 4444 technician.

See `CLAUDE.md` for architecture and rules, `docs/design-system.md` for the UI spec, `docs/deployment.md` for production and
`docs/backlog.md` for known gaps.
