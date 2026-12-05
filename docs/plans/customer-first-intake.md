# Plan: customer-first repair intake

Status: planned (2026-12-05). Each workstream below is sized for its own session. Run them in order; WS2 and WS4 can run
in parallel once WS1 is merged.

## Why

Front desk asks for the phone number first ("I'm back about my phone"). Today the Customer step is step 4 of 6 and the
lookup only returns a name, so staff re-pick a device the shop has already seen, and nobody notices an open ticket or a
recent repair coming back. The data already exists: `repair_tickets` stores `brandId`, `modelId`, `deviceLabel` and
`imeiOrSerial`, and serialized sales link a customer to an IMEI (`sales.customerId` → `sale_items.serializedUnitId` →
`serialized_units` → `catalog_items.modelId`).

## Decisions (settled)

- **Phone is required** to leave the first step. No walk-in skip for now.
- **Warranty rework** exists, with the window in `shop_settings.repair_warranty_days` (default 30, `0` disables it).
  The window starts when the original ticket reached `COMPLETED` (first `repair_status_logs` row with that
  `to_status`), and is checked against the new ticket's `signedAt` so offline replays are judged by intake time.
- A rework is a **link plus badge**, not automatic pricing: the new ticket stores `rework_of_ticket_id`, the estimate is
  prefilled to `0` but stays editable.
- Rework may point at a ticket from **any outlet** (warranty is shop-wide). The source ticket must belong to the same
  customer and be `COMPLETED`.
- Known devices are **derived** (no `customer_devices` table).
- Customer history is shown across all outlets as **summaries** (ticket number, outlet, device, status, date). "View
  ticket" opens the drawer only when the ticket is in the terminal's outlet (or the staff is OWNER), matching
  `getRepairDetail` scoping. No cost price anywhere (invariant 9).
- Lookup stays **online-only**. Offline, the Customer step shows the current note and the Device step shows only the
  normal type grid.

## Out of scope (add to `docs/backlog.md` when done)

- Editing customer notes from the counter (needs a mutation endpoint). Notes are shown read-only.
- Offline customer cache in Dexie (customer data on terminals).
- Sales warranty (a purchased phone's own warranty period). Purchased devices show "Bought here · date" only.
- Alternate contact / preferred language fields.

## Shared contract (WS1 owns it; everyone else codes against it)

`packages/shared/src/enums.ts`:

```ts
export const KNOWN_DEVICE_SOURCES = ["REPAIR", "PURCHASE"] as const;
```

`packages/shared/src/schemas/repair.ts`. The lookup query is unchanged (`{ phone }`); the result grows:

```ts
customerTicketSummarySchema = z.object({
  id: uuidSchema,
  ticketNumber: z.string(),
  outletId: uuidSchema,
  outletName: z.string(),
  deviceLabel: z.string(),
  status: repairStatusSchema,
  createdAt: isoDateTimeSchema,
  completedAt: isoDateTimeSchema.nullable(),
});

knownDeviceSchema = z.object({
  key: z.string(),                       // imei when present, else `model:<modelId>`, else `label:<deviceLabel>`
  source: z.enum(KNOWN_DEVICE_SOURCES),  // PURCHASE wins when both match the same IMEI
  categoryId: uuidSchema.nullable(),     // via models → brands.categoryId (or catalog_items.categoryId)
  brandId: uuidSchema.nullable(),
  modelId: uuidSchema.nullable(),
  deviceLabel: z.string(),
  imeiOrSerial: z.string().nullable(),
  lastSeenAt: isoDateTimeSchema,         // latest ticket createdAt or sale date
  purchasedAt: isoDateTimeSchema.nullable(),
  lastTicket: customerTicketSummarySchema.nullable(),
  /** Set when the latest COMPLETED ticket for this device is inside the warranty window right now. */
  rework: z.object({
    ticketId: uuidSchema,
    ticketNumber: z.string(),
    completedAt: isoDateTimeSchema,
    expiresAt: isoDateTimeSchema,
  }).nullable(),
});

customerLookupResultSchema = z.object({
  customer: customerSchema.nullable(),
  devices: z.array(knownDeviceSchema),            // newest first, max 8
  openTickets: z.array(customerTicketSummarySchema), // status in OPEN_REPAIR_STATUSES or READY
  history: z.array(customerTicketSummarySchema),     // latest 5 not in openTickets
  stats: z.object({ visits: z.number().int(), totalSpentSen: senSchema }), // tickets + sales; spent = sales.total + tickets.finalTotal
});
```

`createRepairSchema` gains `reworkOfTicketId: uuidSchema.nullable().optional()`. `repairDetailSchema` and
`repairListItemSchema` gain `reworkOf: { id, ticketNumber } | null`. `shopSettingsSchema` /
`updateShopSettingsSchema` gain `repairWarrantyDays` (int, 0 to 365).

When no customer matches, return `{ customer: null, devices: [], openTickets: [], history: [], stats: { visits: 0, totalSpentSen: 0 } }`.

---

## WS1: database, shared contract, API

**Scope:** `packages/db`, `packages/shared`, `apps/api` (repair + shop modules), `apps/admin` settings form field.

1. Schema: `shop_settings.repair_warranty_days integer not null default 30` with check `between 0 and 365`;
   `repair_tickets.rework_of_ticket_id uuid` self-reference (`on delete set null`) plus an index. `bun run db:generate`,
   `db:migrate`. Seeds: give one demo customer a COMPLETED ticket within 30 days and one serialized sale with
   `customerId`, so WS2/WS3 have data to see.
2. Shared: the contract above, `KNOWN_DEVICE_SOURCES` in `enums.ts`, shop settings fields.
3. API `lookupCustomer` (`apps/api/src/modules/repair/service.ts`): split into small query helpers
   (`knownDevicesFor`, `ticketSummariesFor`, `customerStats`) in a new `customer-lookup.ts` file; the service stays a
   thin orchestrator. Dedupe devices by `key`. Never select `costPriceSen`, `passcode`, `techToken`.
4. API `createRepair`: when `reworkOfTicketId` is set, validate inside the transaction that the source ticket has the
   same customer (by phone → customer id), is `COMPLETED`, and `signedAt <= completedAt + repairWarrantyDays`. On
   failure return `409` with code `REWORK_NOT_ELIGIBLE`. Idempotent replays are unaffected.
5. Repair detail/list return `reworkOf`.
6. Admin: number field "Repair warranty (days)" in `apps/admin/src/components/settings/shop-settings-form.tsx`, with
   EN/MS strings.
7. Tests in `apps/api`: lookup for unknown phone, repair-only device, purchase-only device, IMEI dedupe across both,
   open-ticket split, rework window edges (day N in, day N+1 out, `0` disables), customer mismatch → 409, no
   `costPriceSen` in lookup JSON.

**Gate:** `bun run typecheck && bun run lint && bun run test`. Commit as `feat(repair): …` / `feat(db): …`.

**Done (2026-12-05). Notes for WS2 to WS4:**

- `stats.totalSpentSen` is completed sales plus the deposits of COMPLETED tickets (a pickup sale only charges the
  balance, so adding `finalTotal` would double count). `visits` is tickets plus completed sales that settled no ticket.
- `completedAt` is only set while the ticket is still `COMPLETED` (a voided pickup sends it back to READY).
- `REWORK_NOT_ELIGIBLE` is exported from `@baiki/shared` for the outbox policy (WS3).
- Seed: Zarina Yusof `0137770101` bought a used iPhone 13 at KT-HQ (IMEI `356938035643825`), had it repaired there
  (`R-2611-0901`, completed 10 days before the seed ran, so rework is offered for 20 more days) and a Galaxy S23 Ultra
  repaired at Dungun three months earlier (`R-2611-0902`, outside the window). Re-seeding does not move those dates;
  if the window has lapsed, delete her sales/tickets and re-seed.

## WS2: counter intake, customer first

**Depends on:** WS1. **Scope:** `apps/counter/src/lib/intake-draft.ts`, `pages/intake-page.tsx`,
`components/intake/*`, i18n `intake.ts` EN/MS.

1. Reorder `INTAKE_STEPS` to `customer, device, model, issue, terms, summary`; update `isStepComplete` (switch on
   step `key`, not index, so future reorders are safe) and `TERMS_STEP`. Update `intake-draft.test.ts`.
2. Move the lookup into a `useCustomerLookup(phone)` hook (`src/lib/` or `src/hooks/`) so the Customer step, the Device
   step and the summary panel share one query.
3. **Customer step** (fills the empty area). Left: phone, then name (when matched, a confirmed name with an Edit
   action instead of an empty-looking input). Right/below: `customer-context-panel.tsx` with
   - open-ticket warning card(s): ticket number, device, status, outlet, "View ticket" (opens existing
     `repair-detail-drawer` when in scope),
   - history strip (latest 5), visits and total spent (`formatSen`), read-only notes.
   For an unknown number: a short "New customer" state, not blank space.
4. **Device step**: when `devices.length > 0`, show a "Known devices" row of large tiles above the type grid (label,
   IMEI tail, "Bought here" or "Last repair <date>"). Tapping one patches `categoryId`, `brandId`, `modelId`, `imei`
   and jumps to Issues (the model step shows as done). A device whose model was deleted (`modelId` null) prefills IMEI
   only and continues to the normal pickers. Keep the existing type grid below as "Another device".
5. Keep `intake-page.tsx` under 200 lines: extract the step switch into `intake-step-body.tsx`.
6. Design rules: `@baiki/ui` controls only, semantic tokens, 48px controls, the panel stacks under 768px, every string
   via `t()`.
7. Update `scripts/e2e.ts` for the new step order (phone first) and add a returning-customer path using the seed from
   WS1.

**Gate:** typecheck, lint, test, `bun run test:e2e` with `bun run dev` running. Commit `feat(counter): …`.

**Done (2026-12-05). Notes for WS3 and WS4:**

- `useCustomerLookup(phone)` (`src/lib/use-customer-lookup.ts`) is called once in `intake-page.tsx` and passed down;
  `data` is undefined offline or for an incomplete number.
- Known-device picks go through `knownDevicePatch(tree, draft, device)` in `intake-draft.ts`, which returns the patch
  and the next step key. A device whose category still exists but whose model is gone keeps the category and IMEI and
  lands on Brand & model (one step further than the plan's "IMEI only"). The rework choice (WS3) hooks in at
  `pickKnown` in `intake-page.tsx` and the tile `meta` in `known-devices.tsx`.
- The T&C dialog now opens when leaving Issues (the step before Tech & terms).
- The customer name autofills once per matched customer and is shown as confirmed text with "Edit name"; a number that
  stops matching clears a name we filled. E2E checks `data-testid="confirmed-customer-name"`.

## WS3: warranty rework flow

**Depends on:** WS2 (same files). **Scope:** counter intake, receipt, repair drawer; admin repair detail/list;
tracker (badge only).

1. Draft gets `reworkOfTicketId: string | null`; `buildIntakePayload` sends it. The outbox payload is an
   unindexed field, so no Dexie `version(n)` bump is needed (check `db.ts` stores to confirm).
2. Known device tile with `rework` shows a "Under warranty until <date>" badge. Picking it opens a choice: "Warranty
   rework of KT-0042" or "New repair". Choosing rework sets `reworkOfTicketId` and prefills the estimate to `0`.
3. Show the link in the summary step and summary panel, the intake receipt (`intake-receipt-view.tsx`), the counter
   repair drawer and admin repair detail ("Rework of KT-0042"), and a filter or badge in the admin repair list.
4. Handle `409 REWORK_NOT_ELIGIBLE` from the outbox: surface it like other replay conflicts so staff can resubmit
   without the link.
5. Tests: draft/payload unit tests; E2E: returning customer → warranty device → rework → receipt shows the link.

**Gate:** as WS2, plus `bun run test:e2e:admin`. Commit `feat(repair): …`.

**Done (2026-12-05). Notes:**

- The draft holds `reworkOf: { id, ticketNumber } | null` (the number is for display). `applyDraftChange` drops it
  when the phone, category, brand or model changes by hand; IMEI and estimate edits keep it.
- The outbox snapshot gains an optional `receipt.reworkOfTicketNumber` (unindexed, no Dexie bump). A `409
  REWORK_NOT_ELIGIBLE` replay fails without plain Retry; the outbox chip offers "Submit as a new repair", which
  clears the link from payload and receipt and requeues. The estimate stays at whatever was queued (RM 0 by default).
- The public tracker payload gains `reworkOfTicketNumber` (the customer's own earlier ticket number) for the badge.
- Admin has no repair list or detail screen yet, so step 3's admin part is deferred (see `docs/backlog.md`).

## WS4: phone search starts an intake

**Depends on:** WS1 only (can run beside WS2; touches only top-bar and routing).

1. In `components/top-bar/global-search-results.tsx`, when the query is a valid MY phone, show a customer row (name or
   "New customer") with **New repair** (and **Sell** if the POS already takes a customer).
2. **New repair** navigates to the Repair tab with `?phone=` (typed search param on the intake route). `intake-page`
   seeds `draft.phone` from it once, then clears the param.
3. Tests: E2E search → New repair → phone prefilled → lookup note visible.

**Gate:** typecheck, lint, test, `test:e2e`. Commit `feat(counter): …`.

**Done (2026-12-05). Notes:**

- The customer row shows when the term reads as a MY phone after stripping spaces, dashes and `+`; it shares the
  `useCustomerLookup` cache with intake. Tapping the tile or **New repair** both start the intake.
- No **Sell**: the POS cart has no customer (noted in `docs/backlog.md`).
- `?phone=` is validated by `intakeRouteSearchSchema` (digits; numbers accepted because the router parses
  `60…` as one). The intake page **resets to a fresh draft** with that phone (an in-progress draft or a receipt view
  is replaced, since staff asked for a new repair), then clears the param (`use-intake-phone-param.ts`).

---

## Running a workstream in a new session

Paste: "Implement WS<n> from `docs/plans/customer-first-intake.md`." Inside the session, keep the main context for
the code and delegate:

- `schema-test-runner` for `db:generate`/`db:migrate`/`db:seed` and the gates,
- `git-committer` for the commit once the gates pass.

Each WS ends by ticking its box here and noting anything it deferred in `docs/backlog.md`.

- [x] WS1 database, shared contract, API
- [x] WS2 counter intake, customer first
- [x] WS3 warranty rework flow
- [x] WS4 phone search starts an intake
