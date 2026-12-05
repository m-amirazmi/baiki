# User flows

Diagrams of how people move through Baiki, drawn from the code as of December 2026. When a flow changes, update its
diagram in the same commit. Each section ends with friction notes: open questions and gaps for the UI pass.

## Repair lifecycle

### Who touches a ticket

| Actor      | Where                               | Auth                                                     |
| :--------- | :---------------------------------- | :------------------------------------------------------- |
| Front desk | Counter: Intake, Records, Sell      | Terminal bound to an outlet + 4-digit staff PIN          |
| Technician | Tracker `/t/$techToken` (own phone) | Per-ticket link + PIN of any tech/manager of that outlet, or the owner |
| Customer   | Tracker `/r/$trackingToken`         | Receipt QR only, read-only                               |
| Cashier    | Counter: Sell                       | Staff PIN                                                |

### End to end

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant D as Counter (front desk)
    participant O as Outbox (Dexie)
    participant A as API
    actor T as Technician (/t link)
    participant R as Tracker (/r link)

    C->>D: Brings device
    D->>D: Intake wizard (customer, device, model, issue, T&C + signature, tech, summary)
    D->>O: Create ticket (clientMutationId, client-made trackingToken)
    D-->>C: Thermal receipt with tracking QR (prints even offline)
    O->>A: Replay when online → ticket INTAKE, techToken issued
    Note over D,A: Handoff stays disabled until the ticket syncs (techToken comes from the server)
    D->>T: Technician handoff: wa.me message or QR of /t link
    T->>A: Open link → PIN unlock (tech session cookie)
    loop Workbench
        T->>A: Status DIAGNOSING / WAITING_PARTS / IN_REPAIR
        T->>A: Add parts (stock out) / services, photos, notes
    end
    T->>A: Status READY
    C->>R: Scans receipt QR at any time
    R->>A: Public status, cost breakdown, photos
    Note over C,R: No push to the customer: they check the QR or the shop calls them
    C->>D: Comes to collect
    D->>A: Sell: ticket in cart → checkout (balance after deposit)
    A->>A: Ticket COMPLETED, saleId set, tech link closes
    D-->>C: Sale receipt; warranty window starts
```

### Status machine

Source: `packages/shared/src/repair-flow.ts`. The tech can set only the four work statuses. COMPLETED comes only from POS
checkout. CANCELLED needs the counter channel and the OWNER, OUTLET_MANAGER or FRONTDESK role.

```mermaid
stateDiagram-v2
    [*] --> INTAKE: counter intake
    INTAKE --> DIAGNOSING: tech
    INTAKE --> IN_REPAIR: tech
    DIAGNOSING --> WAITING_PARTS: tech
    DIAGNOSING --> IN_REPAIR: tech
    DIAGNOSING --> READY: tech
    WAITING_PARTS --> DIAGNOSING: tech
    WAITING_PARTS --> IN_REPAIR: tech
    IN_REPAIR --> WAITING_PARTS: tech
    IN_REPAIR --> READY: tech
    READY --> IN_REPAIR: tech (reopen)
    READY --> COMPLETED: POS checkout
    COMPLETED --> READY: pickup sale voided
    INTAKE --> CANCELLED: counter
    DIAGNOSING --> CANCELLED: counter
    WAITING_PARTS --> CANCELLED: counter
    IN_REPAIR --> CANCELLED: counter
    READY --> CANCELLED: counter
    CANCELLED --> [*]
    COMPLETED --> [*]
```

Parts and services can be edited only while the ticket is open (INTAKE to IN_REPAIR). Parts must be removed, which
restocks them, before a cancel.

### Counter intake

```mermaid
flowchart TD
    start([Intake tab]) --> cust
    search([Top-bar phone search → New repair]) -->|phone prefilled| cust
    cust[1 · Customer: name + WhatsApp phone] --> known{Known devices for this phone?}
    known -->|pick one| warranty{Inside warranty window?}
    known -->|none / new device| dev
    warranty -->|no| skip[Prefill pickers]
    warranty -->|yes| rework{Rework dialog}
    rework -->|Rework of the old ticket| skip
    rework -->|New repair| skip
    skip -->|model still exists| issue
    skip -->|model removed, IMEI kept| dev
    dev[2 · Device type] --> model[3 · Brand + model]
    model --> issue[4 · Issues + reported text, estimate, deposit]
    issue -->|Next| tnc[[T&C dialog: accept + sign]]
    tnc --> terms[5 · Terms: signature + pick technician, optional]
    terms --> sum[6 · Summary]
    sum -->|Create ticket| outbox[(Outbox)]
    outbox --> receipt[Receipt view: print · handoff · new intake]
    outbox -. online .-> api[API]
    api -->|201 / 200 replay| synced[Ticket number final, handoff enabled]
    api -->|409 tracking token clash| regen[Regenerate token, up to 3×] --> reprint[/Reprint required banner/]
    api -->|409 rework not eligible| drop[Offer: drop rework link and resubmit]
    api -->|network / 401 / 5xx| outbox
```

### Pickup and payment

```mermaid
flowchart LR
    a[Sell: Ready repairs button] --> cart
    b[Records › Repairs: ready queue › Collect & pay] -->|/?ticket=id| cart
    c[Top-bar search result › Collect] -->|/?ticket=id| cart
    cart[Cart: ticket line = final total − deposit, plus any retail items] --> pay[Payment: cash / card / DuitNow QR / transfer / split]
    pay --> out[(Outbox)] -.-> api[API checkout]
    api -->|ticket still READY| done[COMPLETED · tech link closed]
    api -->|409 TICKET_NOT_READY| fix[Failed row: retry by hand]
    done -->|sale voided| back[Ticket back to READY]
```

### Technician workbench (`/t/$techToken`)

```mermaid
flowchart TD
    open([Open link from WhatsApp or QR]) --> valid{Token valid?}
    valid -->|no| nf[Not found]
    valid -->|yes| closed{Ticket COMPLETED, CANCELLED or paid?}
    closed -->|yes| rej[Closed notice]
    closed -->|no| locked{Tech session?}
    locked -->|no / expired| pin[PIN unlock · rate limited per token and IP] --> wb
    locked -->|yes| wb[Workbench]
    wb --> st[Status buttons: allowed transitions only]
    wb --> items[Parts / services from catalog]
    wb --> ph[Photos: diagnostic, after repair]
    wb --> notes[Diagnostic notes]
    wb --> lock[Lock] --> pin
```

### Customer tracker (`/r/$trackingToken`)

```mermaid
flowchart TD
    qr([Scan receipt QR]) --> v{Token format valid?}
    v -->|no| inv[Invalid link]
    v -->|yes| f{Ticket on server?}
    f -->|not yet, intake still in outbox| sync[Syncing state: poll every 15 s for 10 min, then stale + retry]
    f -->|yes| found[Status stepper · cost breakdown · photos · shop info]
    found -->|CANCELLED| canc[Cancelled panel replaces stepper]
```

### Friction notes

1. **No way to cancel or change status from the counter.** The API allows it (`PATCH /repairs/:id/status`, counter
   channel, cancel roles), but the repair detail drawer has no status controls, and admin has no repairs page. A ticket
   the customer abandons can't be cancelled from any screen.
2. **Tech assignment is fixed and loose.** The technician is picked once, in the Terms step, and is optional. There is no
   reassign later. The PIN unlock accepts any tech or manager at the outlet, so the assignment only decides who gets the
   WhatsApp message. An unassigned ticket's handoff shows the QR alone.
3. **Customer stepper invents history.** Every step before the current one shows a tick, so a ticket that went
   INTAKE → IN_REPAIR shows Diagnosing and Waiting parts as done. WAITING_PARTS also reads as a required stage.
   The status log already exists and could drive the stepper.
4. **No "ready" signal to the customer.** READY changes the tracker, but nobody tells the customer. A counter-side
   `wa.me` "your device is ready" link to the customer phone would fit invariant 11.
5. **READY → IN_REPAIR is silent.** The tech can reopen a ready ticket; the counter's ready queue just loses the row and
   the customer's stepper goes backwards with no note.
6. **Handoff waits for sync.** An offline intake can print a receipt but cannot hand off to the tech until the outbox
   replays. That's correct, but the receipt view is the only place that says so.
7. **Three doors to Collect & pay** (Sell modal, Records ready queue, search result). All of them land in the same
   cart, which is fine. Records' detail drawer opens only online, which isn't shown on the row.
8. **Warranty starts at the first completion.** If a pickup sale is voided and the ticket is paid again later, the
   rework window still counts from the first COMPLETED log.
