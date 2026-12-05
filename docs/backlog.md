# Backlog

Known gaps after the initial build (phases 0A to 5D, history in git). Remove an item when it ships.

## UI and user flow

- Counter features planned for the top bar slots, not built: trade-in (shown as a disabled tab), refund/return, warranty and membership in the global search results, shift and cash drawer.
- The POS cart is in memory only, so switching to another tab (or Collect & pay from the repair queue) drops a cart in progress.
- Admin header on phones truncates the name/role to one letter ("O…").
- Inactive staff still hold their PIN: PINs are unique per branch including `INACTIVE` users, so a PIN can never be reused.
- Staff assigned to an inactive outlet show "-" as their branch.
- No UI to restock `DEFECTIVE` serials, no password reset, no cancel from the tech workbench.
- `FAILED` sales in the counter outbox cannot be dismissed.
- The reprint-required notice borrows `border-primary` because there is no warning token.
- `ResponsiveModal` and `OfflineNotice` are duplicated in counter and admin; they belong in `@baiki/ui`.
- Admin item pickers load an unpaged item list; the counter catalog is capped at 10k items.
- Tracker is online-only.
- Intake tile stats (`GET /counter/repair-stats`) are not cached in Dexie, so the tiles show only counts offline. The public tracker page does not list a ticket's predefined issues.
- Admin has no repair list or detail screen, so warranty reworks ("Rework of R-…") are visible only in the counter
  (list badge, drawer, receipt) and the tracker.
- A warranty rework resubmitted as a new repair after `REWORK_NOT_ELIGIBLE` keeps the RM 0 estimate it was queued
  with; the counter has no way to edit it from the outbox.
- Global search offers **New repair** for a phone number but not **Sell**: the POS cart has no customer to attach.
- Customer-first intake out of scope: editing customer notes from the counter (no mutation endpoint, notes are
  read-only), an offline customer cache in Dexie, a purchased phone's own sales warranty ("Bought here · date" only),
  alternate contact and preferred language fields.
- Deactivating a repair issue is the only way to retire it; there is no delete (tickets keep their frozen name either way).

## i18n

- Most MS strings are machine-drafted and listed in `packages/shared/src/i18n/review.ts` (`MS_NEEDS_REVIEW`) for native review.
- Non-component errors are English only: `ApiRequestError` messages, server PIN errors.
- `index.html` title, PWA manifest name and logo alt text are not translated.

## Testing

- Service worker and manifest checks only run against `vite preview` with `E2E_REQUIRE_SW=1`.
- `scripts/` (Playwright) is not covered by `bun run typecheck`.

## Deployment (deferred)

- `Dockerfile`, `docker-compose.prod.yml` and `Caddyfile` have never been built or run.
- Migrations are run by hand; the anonymous-read bucket policy for public photo URLs is not automated.
- Deepsky CSV column mapping is a guess until checked against a real export.
