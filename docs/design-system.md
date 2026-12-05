# Baiki POS Design System (AfixGadget "Industrial Workshop")

> Source of truth for every screen in Phase 5 (`packages/ui`, `apps/counter`, `apps/admin`, `apps/tracker`).
> Stack: **shadcn/ui on Tailwind CSS v4** with `tw-animate-css` and `lucide-react` icons. All tokens live in `packages/ui/src/styles/globals.css`.
> The three rules that matter most: **(1) every control is the same height; (2) every field has the same surface; (3) the counter is touch-friendly and offline-first.**

---

## 1. Visual Language

Reference screenshots (supplied by the owner) show these screens: terminal bind / remote sign-in, staff PIN unlock, POS checkout, and the 6-step repair intake in dark and light themes. The rules below come from them.

| Element | Rule |
| :-- | :-- |
| Theme | `counter` defaults to **dark**. Light is available through the DARK/LIGHT toggle. `admin` and `tracker` follow the system theme. The choice persists in `localStorage`. |
| Brand accent | `#FFD100` (AfixGadget yellow): a 4px top bar on every app shell, active nav item (admin sidebar, counter tab underline), primary CTA in dark, focus ring. |
| Corners | **Square everywhere**: `border-radius: 0 !important` on `*`. Never add `rounded-*`. |
| Background | Page canvas uses `afix-grid-bg` (64px faint grid). Cards and panels sit on `bg-card` with a `border`. |
| Accent bar | `afix-accent-bar` (3px yellow left border) on page headers, terminal and branch status cards, and summary blocks. |
| Typography | **Outfit** (sans/heading) and **Fira Code** (mono). Self-hosted via `@fontsource-variable/outfit` and `@fontsource-variable/fira-code`. No CDN, no `next/font`. |
| Headings | Page title: `text-2xl font-extrabold uppercase tracking-tight`. Section title: `text-sm font-bold uppercase tracking-wider`. Eyebrow/label: `text-xs font-semibold uppercase tracking-widest text-muted-foreground`. |
| Mono usage | Money (`formatSen()` → `RM 150.00`), SKUs, IMEIs, ticket/receipt numbers, keyboard hints (`[0-9] • [BACKSPACE] • [ESC]`), status chips. |
| Sidebar | **Admin only.** Dark in **both** themes (`--sidebar` tokens). It has section groups (`OPERATIONS`, `MANAGEMENT`) and collapses to an icon rail. The footer holds the EN/MS + DARK/LIGHT toggles and `COLLAPSE MENU`. The counter has no sidebar (see 1.1). |
| Header | Admin: branch name + `HQ` badge (left), staff dropdown with role badge (right). Counter: the compact top bar in 1.1. |

### Recurring patterns (build once in `@baiki/ui`)

- **`StatusChip`**: small square dot + uppercase mono text (`■ TERMINAL ACTIVE`, `■ ACTIVATION REQUIRED`). Dot colour is semantic: green = ok, yellow = attention, red = error, muted = neutral.
- **`SelectableTile`**: a large tap target with an icon box on the left, title + subtitle, and a check icon on the right when selected. Selected state: `border-foreground bg-muted`. Used for device type, brand, model, category, and technician pickers. **Prefer tiles over radios/selects for pickers.**
  - `size="lg"` (`min-h-28`, 64px icon box, `text-lg` title) is for the primary intake pickers (device type, brand, model). Its `meta` slot is one small mono muted line of stats: item counts in the subtitle, then this outlet's fixed count and the top model or top issue (`components/intake/taxonomy-meta.tsx`). Stats are online only; offline the meta line is hidden.
  - Multi-select pickers (intake repair issues, admin issue categories) pass `role="checkbox"`; `selected` toggles. Single-choice pickers keep the default `role="radio"`.
- **Badges and meta lines** (see 1.2): a badge or a tile's grey meta line is either one fixed word or `Label: value`. Never a sentence.
- **`StepperTabs`**: numbered boxes (`[1] DEVICE TYPE`). Full width with equal-width columns: one row on tablet and desktop, 3 per row on phones. Labels wrap. States: current (inverted foreground, so it never reads as a primary selection), complete (check icon), upcoming (muted). Each step reads `STEP n OF 6`.
- **`StickyFooterNav`**: `← Previous` (outline) on the left, `Continue →` (primary) on the right. Pinned to the bottom of the content column with `env(safe-area-inset-bottom)` padding.
- **`SummaryPanel`**: the right-hand review column (`REVIEW REPAIR INTAKE`, `CURRENT SALE`). Label/value rows split by separators, with the total in bold and money in mono.
- **`SegmentedToggle`**: joined buttons (`EN | MS`, `DARK | LIGHT`). The active segment is filled `primary`.
- **`PageHeader`**: accent-bar card with eyebrow (`COUNTER SYSTEM • BAIKI POS`), title, description, and optional right-side actions or step counter.
- **`EmptyState`**: a dashed-border box with a centred icon + muted sentence (`No ready repair tickets at this branch.`).
- **Split auth screen** (bind/PIN): the left column holds the eyebrow chip, huge uppercase headline, status cards and registered-branch chips. The right column holds the form card. A yellow diagonal panel sits behind it. Footer shows the version on the left and keyboard hints on the right.

### 1.1 Counter navigation (top bar, no sidebar)

The counter has few destinations, and screen width belongs to the work area (cart, intake form, PinPad). It uses one compact top bar instead of `AppShell`'s sidebar:

```
[KT] Kuala Terengganu │ Sell │ Repair │ Trade-in │  🔍 Phone / IMEI / ticket │ Records │ ●Online │ AA ▾ │ 🔒
```

**Where things go.** Every counter feature fits one of four slots. A new feature becomes an action in an existing slot, not a new nav entry.

| Slot | Holds | Rule |
| :-- | :-- | :-- |
| **Mode tabs** | Starting a new transaction: `Sell` (POS), `Repair`, `Trade-in`; later `Refund` if it needs its own screen | At most **4** tabs. Only things a customer walks up to the counter *to do*. |
| **Global search** | Lookup by phone, IMEI/serial, ticket or receipt number. Results show the customer's repairs, purchases, warranty status and membership, with actions (`Collect & pay`, `Start warranty repair`, `Reprint`, stock at other branches) | Warranty and membership are **not** tabs. They live in search results and inside the Sell/Repair flows (attach member at checkout, warranty flag at intake). |
| **Records** | One screen with its own tabs: `Sales`, `Repairs`, `Trade-ins` | Carries the unsynced-sales badge. |
| **Staff menu** | Shift and cash drawer (float, cash in/out, end-of-day count), re-bind terminal, EN/MS, DARK/LIGHT | `LOCK COUNTER` stays its own icon button next to it. |

The `Repair` tab opens on the **intake form** first. A section switch at the top of the page (`New intake` | `Repair list`) leads to the repair list (`Ready for pickup` with `Collect & pay`, `In progress`). The top bar also shows the AfixGadget logo and the app name (`Baiki POS`, from `lg` up) on the left.

**Compact styling.** The bar is a quiet strip, not a toolbar. Navigation is not the operational focus, so its controls are deliberately smaller than the work area's:

- Every bar control (tabs, search trigger, `Records`, staff menu trigger, lock) is **40px** (`h-(--nav-control-h)`) and carries `data-slot="topbar-control"`. This is the only exception to the 48px rule below 48px, and 40px is the floor. The E2E scripts measure these at exactly 40px.
- One row, about 72px tall in total (40px controls + 16px padding top and bottom), flat: `bg-background` + `border-b`, no shadow, no filled background. At least 8px between controls.
- Tabs are text only, `text-sm font-semibold`, ghost style. The active tab gets a 2px `primary` underline on the bar edge. No pills, no icons. Not-yet-built modes (`Trade-in`) show as a disabled tab with a `Soon` badge.
- Search is a slim trigger that opens the search panel (a full-screen sheet on phones).
- `Records` is icon-only below `xl` and lock below `2xl`, both with `aria-label`.
- Connection status is a single square dot at the start of the staff menu button (green online, yellow syncing, red offline), with the text for screen readers and on hover. No `ONLINE` chip.
- The staff menu trigger is an outline button (border all around) so it reads as a dropdown: connection dot, staff name (initials below `xl`), role badge. It never repeats the outlet, which is already on the left of the bar.
- The active tab's 2px underline sits on the header's bottom edge (on the bottom bar's top edge on phones), not under the 40px control. The outlet badge is small, and the staff menu shows initials below `xl`. Icons are 16px.
- Everything the bar opens (staff menu items, the search panel, its input and results) is normal work UI and keeps 48px.
- Under 768px the mode tabs move to a bottom bar (40px tabs + safe-area padding) and search collapses to an icon.

The bar is built in `apps/counter` (`CounterTopBar`). Admin keeps `AppShell`.

---

### 1.2 Badges and labels on cards

A badge or a tile's meta line is **one fixed word** (`Online only`, `Soon`, a status) or **`Label: value`**. No
sentences: an explanation goes in a dialog, a tile subtitle in a picker, or a hint. The badge itself carries the
context (only a device under warranty has a `Warranty` badge), so the label never says "under" or "until".

- `Label: value` goes through `InfoBadge` (a badge) or `InfoMeta` (plain text in a tile's `meta`/`subtitle` line or a
  table cell). Both take a typed `label` from `INFO_LABELS` (`packages/shared/src/info-labels.ts`) and format with the
  `label.pair` string, so the separator is the same everywhere.
- Reuse an approved label before adding one. A new label needs `label.<name>` in EN and MS and an entry in
  `INFO_LABELS`; `info-labels.test.ts` fails otherwise, and fails if a label grows past two words.
- Dates are `formatDate` (`25 Dec 2026`), ticket numbers and money stay mono.

| Label | Shows | Where | Kind |
| :-- | :-- | :-- | :-- |
| `Warranty` | `Warranty: 25 Dec 2026` (window end) | Known-device tile | `InfoBadge` default, shield icon |
| `Rework` | `Rework: R-2611-0901` (source ticket) | Intake summary, repair list, repair drawer, tracker; receipt row label | `InfoBadge` (summary: default) |
| `Bought` | `Bought: 21 Oct 2026` | Known-device tile (serialized purchase) | `InfoMeta` |
| `Repaired` | `Repaired: 1 Sep 2026` (last ticket) | Known-device tile | `InfoMeta` |
| `Fixed` | `Fixed: 26` (this outlet) | Device type, brand and model tiles | `InfoMeta` |
| `Top` | `Top: iPhone 14` | Device type, brand and model tiles | `InfoMeta` |
| `Stock` | `Stock: 4` | POS product tile (`Out of stock` at 0) | `InfoMeta` |
| `Approved` | `Approved: Siti` (manager) | POS discount, admin stock ledger | `InfoBadge` / `InfoMeta` |

Fixed single words, kept as plain `Badge`: `Online only` (POS tile), `Soon` (Trade-in tab), outlet code (`KT-HQ`), staff
role, counts (`3` on Ready repairs), admin `Active`/`Inactive`, item type, movement type, `Serialized`. Statuses use
`StatusBadge`; terminal and outbox state use `StatusChip`. Counts in a subtitle (`9 brands · 38 models`, `IMEI …3825`)
stay as they are.

## 2. Consistency Rules (non-negotiable)

### 2.1 One control height

| Token / size | Height | Used for |
| :-- | :-- | :-- |
| `--control-h` (**default**) | **48px** (`3rem`) | **Every** Input, Textarea min-height, Select trigger, Combobox, Button, IconButton (48×48), Toggle, SegmentedToggle, search box, Checkbox row hit area |
| `--nav-control-h` | 40px (`2.5rem`) | **Counter top bar controls only** (section 1.1), marked `data-slot="topbar-control"` |
| `xl` | 56px | At most **one** primary CTA per screen (`COMPLETE SALE`, `SIGN IN & BIND TERMINAL`, `CREATE TICKET`) |
| PinPad key | ≥ 64px | PIN keypad keys only |

- There are no `sm`/`xs` button or input sizes. Remove shadcn's `h-8`, `h-9` and `h-10` defaults and point all variants at `h-(--control-h)`.
- Small toolbar actions like `REFRESH` are 48px buttons (icon + label, or icon-only with `aria-label`).
- Buttons in the same row are always the same height.

### 2.2 One field surface

All text-entry and choice controls (`Input`, `Textarea`, `Select` trigger, `Combobox`, `CurrencyInput`, `PhoneInput`, `BarcodeScannerInput`, search) share **one** `fieldVariants` cva class in `packages/ui/src/lib/field.ts`:

```ts
// base
"h-(--control-h) w-full border border-input bg-field text-field-foreground px-4 text-base " +
"placeholder:text-muted-foreground outline-none transition-colors " +
"focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 " +
"disabled:cursor-not-allowed disabled:opacity-50 " +
"aria-invalid:border-destructive aria-invalid:ring-destructive/30"
```

- `--field` light `#ffffff` / dark `#141417`. Never `bg-transparent`, `dark:bg-input/30`, or any per-component override.
- Select uses shadcn's Radix `Select` with its trigger styled by `fieldVariants`, so it matches inputs. Do not style raw `<select>` elements.
- Autofill must not repaint fields (the blue tint seen in the bind screen). `globals.css` overrides `:-webkit-autofill`.
- Readonly/disabled fields keep the same surface with reduced opacity.

### 2.3 Field layout

- Every field is wrapped by `FormField`: `Label` (uppercase, `text-sm font-bold`) on top, control, then helper or error text (`text-sm`, error in `text-destructive`) below.
- Vertical rhythm: `gap-2` inside a field and `gap-6` between fields. Two-column rows (`TERMINAL NAME | BRANCH`) use `grid gap-4 md:grid-cols-2` and stack on phones.
- Apps never hand-roll `<button>`, `<input>` or `<select>`. Everything comes from `@baiki/ui`.

### 2.4 Colour usage

- Use **only** semantic tokens (`bg-primary`, `text-muted-foreground`, `border-border`, `bg-sidebar`, …). There are no raw hex values or Tailwind palette colours (`bg-zinc-800`, `text-yellow-400`) in `apps/*`.
- The only literal is `#FFD100`. It is allowed inside `globals.css` utilities.

---

## 3. Touch-Friendly Rules

Counters run on PCs, iPads/Android tablets and phones. Design for fingers first, with full keyboard parity.

1. **Hit targets** are at least 48×48px, with at least 8px between adjacent targets. PinPad keys are at least 64px. The only smaller targets are the 40px counter top bar controls (section 1.1).
2. **No iOS zoom:** input font-size is at least 16px (`text-base`).
3. **Correct keyboards:** `inputMode="numeric"` for PIN and sen amounts, `inputMode="tel"` for phone, `inputMode="email"` for email, `inputMode="none"` + `autoFocus` for barcode wedge fields.
4. `touch-action: manipulation` on all interactive elements (removes double-tap delay). Use `select-none` on keypads and tiles.
5. **Never hover-only.** Every affordance is visible without hover, and hover is only an enhancement. Pressed state uses `active:` styles (`active:translate-y-px` / `active:bg-muted`).
6. **Pickers are tiles**, not tiny radios or dense dropdowns, whenever there are 12 options or fewer. Longer lists use a searchable Combobox in a full-screen Sheet on phones.
7. **Dialogs** are full-screen `Sheet`/`Drawer` on phones (< 768px) and centred `Dialog` on tablet and desktop. Destructive confirms use a manager-PIN modal, never a browser `confirm()`.
8. **Scrolling:** the long content column scrolls. The header, stepper and footer stay sticky. Bottom bars add `pb-[env(safe-area-inset-bottom)]`.
9. **Keyboard parity (PC counters):** PinPad accepts `[0-9]`, `[BACKSPACE]` and `[ESC]`. The barcode wedge works whenever the POS screen has focus. `Enter` submits forms. Every control has a visible focus ring.

### Responsive layout

| Width | Admin sidebar | Counter top bar | Side panel (review / cart) | Stepper | Footer actions |
| :-- | :-- | :-- | :-- | :-- | :-- |
| ≥ 1280px (`xl`) | Full, labelled | Tabs + search field + staff name | Fixed right column | One full-width row, equal columns | Sticky bottom of content |
| 768–1279px (`md`–`lg`) | Icon rail | Tabs + slim search, staff initials | Collapsible bottom sheet with a summary bar (total + CTA) | One full-width row, equal columns, labels wrap | Sticky |
| < 768px | Off-canvas drawer (hamburger in header) | Tabs in a bottom bar, search as an icon | Bottom sheet trigger bar | 3-column grid, all steps visible, labels wrap | Sticky, full-width buttons |

Tile grids are `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3` for brand/model and `xl:grid-cols-4` for categories.

---

## 4. Offline-First Rules

The counter keeps selling and taking intakes when the shop Wi-Fi drops.

1. **PWA shell:** `vite-plugin-pwa` (`registerType: "autoUpdate"`) precaches the app shell, self-hosted fonts and icons. `apps/counter` ships an installable manifest (name `Baiki Counter`, theme colour `#111114`). `apps/tracker` precaches its shell only.
2. **Local read cache (Dexie):** catalog items, taxonomy, outlets, shop settings (incl. `tncContent`), the active staff list and recent ready repairs are mirrored into IndexedDB. Screens read Dexie first and TanStack Query revalidates in the background (`networkMode: "offlineFirst"`).
3. **Outbox writes:** repair intake and POS checkout are written to a Dexie outbox with a client-generated `clientMutationId` (UUIDv7), then replayed in order when online. The server is already idempotent on `clientMutationId`. UI states: `QUEUED` → `SYNCING` → `SYNCED` | `FAILED` (with a retry action).
4. **Connection indicator:** `useOnlineStatus()` + a header connection status (admin: `ConnectionIndicator` chip showing `ONLINE` / `OFFLINE` / `SYNCING 3`; counter: a single coloured dot, see 1.1). Offline status never blocks the screen with a modal.
5. **Server-only actions** must show a clear disabled state with an explanatory line, never a silent failure or a spinner that never ends. These actions are PIN unlock, manager-PIN approval (discount, void, adjustment), cross-branch live stock, voids, terminal bind and staff CRUD. In V1 PIN verification stays server-side: an already-unlocked shift continues offline, but a locked terminal needs the network to unlock.
6. **Receipts print from local data.** `ThermalReceipt80mm` renders from the outbox payload, so printing works offline. An offline receipt shows a `PENDING SYNC` mark and a provisional local number until the server assigns `R-`/`S-` numbers.
7. **Loading states** use `Skeleton` with the real control dimensions (48px), so layout never jumps.

---

## 5. i18n & Theme

- EN / MS (Bahasa Melayu) dictionary keys live in `@baiki/shared`. `SegmentedToggle` switches them, and the choice persists in `localStorage`. All visible strings go through `t()`, and uppercase is applied by CSS (`uppercase`), never baked into the strings.
- `ThemeProvider` toggles the `.dark` class on `<html>`. Dark/light both use the same tokens, so there is no `dark:` colour override in app code (except where shadcn components require one internally).

---

## 6. `globals.css` (canonical: `packages/ui/src/styles/globals.css`)

This is the owner-supplied theme with these fixes applied:

- Removed the duplicate `--font-heading` and the circular self-references (`--tracking-normal`, `--spacing`, `--letter-spacing`) from `@theme inline`.
- Added `--field`, `--field-foreground` and `--control-h`.
- Added the semantic `--success` / `--success-foreground` token (light + dark). Use it for "ok" states (`StatusChip` tone `ok`, `ConnectionIndicator`) instead of `chart-3`.
- Added the autofill override and touch defaults.
- Generalised the print selectors to `[data-print="receipt-80mm"]`.

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "@fontsource-variable/outfit";
@import "@fontsource-variable/fira-code";

@source "../**/*.{ts,tsx}";

@custom-variant dark (&:is(.dark *));

.intake-terms-dialog::backdrop {
  background: rgb(0 0 0 / 60%);
  backdrop-filter: blur(6px);
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-field: var(--field);
  --color-field-foreground: var(--field-foreground);
  --font-sans: var(--font-outfit), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-fira-code), ui-monospace, SFMono-Regular, monospace;
  --font-serif: var(--font-merriweather), Georgia, serif;
  --font-heading: var(--font-sans);
  --tracking-tighter: calc(var(--tracking-normal) - 0.05em);
  --tracking-tight: calc(var(--tracking-normal) - 0.025em);
  --tracking-wide: calc(var(--tracking-normal) + 0.025em);
  --tracking-wider: calc(var(--tracking-normal) + 0.05em);
  --tracking-widest: calc(var(--tracking-normal) + 0.1em);
  --shadow-2xl: var(--shadow-2xl);
  --shadow-xl: var(--shadow-xl);
  --shadow-lg: var(--shadow-lg);
  --shadow-md: var(--shadow-md);
  --shadow: var(--shadow);
  --shadow-sm: var(--shadow-sm);
  --shadow-xs: var(--shadow-xs);
  --shadow-2xs: var(--shadow-2xs);
  --color-shadow-color: var(--shadow-color);
  --color-sidebar-ring: var(--sidebar-ring);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar: var(--sidebar);
  --color-success-foreground: var(--success-foreground);
  --color-success: var(--success);
  --color-chart-5: var(--chart-5);
  --color-chart-4: var(--chart-4);
  --color-chart-3: var(--chart-3);
  --color-chart-2: var(--chart-2);
  --color-chart-1: var(--chart-1);
  --color-ring: var(--ring);
  --color-input: var(--input);
  --color-border: var(--border);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-destructive: var(--destructive);
  --color-accent-foreground: var(--accent-foreground);
  --color-accent: var(--accent);
  --color-muted-foreground: var(--muted-foreground);
  --color-muted: var(--muted);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-secondary: var(--secondary);
  --color-primary-foreground: var(--primary-foreground);
  --color-primary: var(--primary);
  --color-popover-foreground: var(--popover-foreground);
  --color-popover: var(--popover);
  --color-card-foreground: var(--card-foreground);
  --color-card: var(--card);
  --radius-sm: calc(var(--radius) * 0.6);
  --radius-md: calc(var(--radius) * 0.8);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) * 1.4);
  --radius-2xl: calc(var(--radius) * 1.8);
  --radius-3xl: calc(var(--radius) * 2.2);
  --radius-4xl: calc(var(--radius) * 2.6);
}

:root {
  --font-outfit: "Outfit Variable";
  --font-fira-code: "Fira Code Variable";
  --control-h: 3rem;

  --background: #f5f5f7;
  --foreground: #1d1d1f;
  --card: #ffffff;
  --card-foreground: #1d1d1f;
  --popover: #ffffff;
  --popover-foreground: #1d1d1f;
  --field: #ffffff;
  --field-foreground: #1d1d1f;
  --primary: oklch(0.18 0.01 260);
  --primary-foreground: oklch(0.98 0 0);
  --secondary: #e4e4e7;
  --secondary-foreground: #18181b;
  --muted: #ececef;
  --muted-foreground: #68686d;
  --accent: #fff3b0;
  --accent-foreground: #3a3000;
  --destructive: #dc2626;
  --destructive-foreground: #ffffff;
  --border: #d4d4d8;
  --input: #d4d4d8;
  --ring: oklch(0.78 0.16 85);
  --success: #15803d;
  --success-foreground: #ffffff;
  --chart-1: #b38f00;
  --chart-2: #1d4ed8;
  --chart-3: #0f766e;
  --chart-4: #7c3aed;
  --chart-5: #c2410c;
  --radius: 0.25rem;
  --sidebar: #111114;
  --sidebar-foreground: #f5f5f5;
  --sidebar-primary: #ffd100;
  --sidebar-primary-foreground: #111114;
  --sidebar-accent: #242428;
  --sidebar-accent-foreground: #ffd100;
  --sidebar-border: #303036;
  --sidebar-ring: #ffd100;
  --shadow-color: #000000;
  --shadow-2xs: 0px 4px 20px 0px hsl(0 0% 0% / 0.03);
  --shadow-xs: 0px 4px 20px 0px hsl(0 0% 0% / 0.03);
  --shadow-sm: 0px 4px 20px 0px hsl(0 0% 0% / 0.05), 0px 1px 2px -1px hsl(0 0% 0% / 0.05);
  --shadow: 0px 4px 20px 0px hsl(0 0% 0% / 0.05), 0px 1px 2px -1px hsl(0 0% 0% / 0.05);
  --shadow-md: 0px 4px 20px 0px hsl(0 0% 0% / 0.05), 0px 2px 4px -1px hsl(0 0% 0% / 0.05);
  --shadow-lg: 0px 4px 20px 0px hsl(0 0% 0% / 0.05), 0px 4px 6px -1px hsl(0 0% 0% / 0.05);
  --shadow-xl: 0px 4px 20px 0px hsl(0 0% 0% / 0.05), 0px 8px 10px -1px hsl(0 0% 0% / 0.05);
  --shadow-2xl: 0px 4px 20px 0px hsl(0 0% 0% / 0.13);
  --tracking-normal: -0.022em;
}

.dark {
  --background: #111114;
  --foreground: #f5f5f5;
  --card: #1a1a1d;
  --card-foreground: #f5f5f5;
  --popover: #222226;
  --popover-foreground: #f5f5f5;
  --field: #141417;
  --field-foreground: #f5f5f5;
  --primary: oklch(0.86 0.17 92);
  --primary-foreground: oklch(0.15 0.02 90);
  --secondary: #e6b800;
  --secondary-foreground: #111114;
  --muted: #242428;
  --muted-foreground: #a1a1aa;
  --accent: #2e280d;
  --accent-foreground: #ffd100;
  --destructive: #dc2626;
  --destructive-foreground: #ffffff;
  --border: #303036;
  --input: #303036;
  --ring: #ffd100;
  --success: #22c55e;
  --success-foreground: #052e16;
  --chart-1: #ffd100;
  --chart-2: #60a5fa;
  --chart-3: #2dd4bf;
  --chart-4: #c4b5fd;
  --chart-5: #fb923c;
  --sidebar: #1a1a1d;
  --sidebar-foreground: #f5f5f5;
  --sidebar-primary: #ffd100;
  --sidebar-primary-foreground: #111114;
  --sidebar-accent: #242428;
  --sidebar-accent-foreground: #ffd100;
  --sidebar-border: #303036;
  --sidebar-ring: #ffd100;
  --shadow-color: #000000;
  --shadow-2xs: 0px 10px 30px 0px hsl(0 0% 0% / 0.2);
  --shadow-xs: 0px 10px 30px 0px hsl(0 0% 0% / 0.2);
  --shadow-sm: 0px 10px 30px 0px hsl(0 0% 0% / 0.4), 0px 1px 2px -1px hsl(0 0% 0% / 0.4);
  --shadow: 0px 10px 30px 0px hsl(0 0% 0% / 0.4), 0px 1px 2px -1px hsl(0 0% 0% / 0.4);
  --shadow-md: 0px 10px 30px 0px hsl(0 0% 0% / 0.4), 0px 2px 4px -1px hsl(0 0% 0% / 0.4);
  --shadow-lg: 0px 10px 30px 0px hsl(0 0% 0% / 0.4), 0px 4px 6px -1px hsl(0 0% 0% / 0.4);
  --shadow-xl: 0px 10px 30px 0px hsl(0 0% 0% / 0.4), 0px 8px 10px -1px hsl(0 0% 0% / 0.4);
  --shadow-2xl: 0px 10px 30px 0px hsl(0 0% 0% / 1);
}

@layer base {
  body {
    letter-spacing: var(--tracking-normal);
    @apply bg-background text-foreground;
    -webkit-tap-highlight-color: transparent;
  }
  * {
    @apply border-border outline-ring/50;
    border-radius: 0 !important;
  }
  html {
    @apply font-sans;
  }
  button, a, [role="button"], input, select, textarea, label {
    touch-action: manipulation;
  }
  input:-webkit-autofill,
  input:-webkit-autofill:hover,
  input:-webkit-autofill:focus {
    -webkit-text-fill-color: var(--field-foreground);
    -webkit-box-shadow: 0 0 0 1000px var(--field) inset;
    caret-color: var(--field-foreground);
    transition: background-color 9999s ease-out 0s;
  }
}

/* AFIX GADGET Industrial Workshop Utilities */
@utility afix-grid-bg {
  background-color: var(--background);
  background-image:
    linear-gradient(to right, color-mix(in srgb, var(--foreground) 4%, transparent) 1px, transparent 1px),
    linear-gradient(to bottom, color-mix(in srgb, var(--foreground) 4%, transparent) 1px, transparent 1px);
  background-size: 64px 64px;
}

@utility afix-accent-bar {
  border-left: 3px solid #ffd100;
}

@utility afix-top-bar {
  border-top: 4px solid #ffd100;
}

@media print {
  @page {
    size: 80mm auto;
    margin: 0;
  }
  body * {
    visibility: hidden !important;
  }
  [data-print="receipt-80mm"],
  [data-print="receipt-80mm"] * {
    visibility: visible !important;
  }
  [data-print="receipt-80mm"] {
    position: absolute;
    top: 0;
    left: 0;
    width: 80mm;
    margin: 0;
    padding: 2mm;
    box-sizing: border-box;
    color: #000;
    background: #fff;
    font-family: monospace;
    font-size: 12px;
    letter-spacing: normal;
  }
}
```

Each app's `src/styles.css` contains only `@import "@baiki/ui/styles.css";` plus `@source` for its own `src`. Vite apps register `@tailwindcss/vite`.

---

## 7. Component Inventory (`packages/ui`)

**shadcn base** (generated with the shadcn CLI into `packages/ui/src/components/ui/`, then patched to the size and field rules): `button`, `input`, `textarea`, `label`, `select`, `checkbox`, `card`, `badge`, `separator`, `dialog`, `sheet`, `drawer`, `dropdown-menu`, `tabs`, `toggle`, `toggle-group`, `tooltip`, `table`, `skeleton`, `scroll-area`, `sonner`, `command` (Combobox).

**Baiki primitives** (`packages/ui/src/components/`, each < 150 lines):
- Forms: `FormField`, `CurrencyInput` (integer sen), `PhoneInput` (`601…` normaliser), `BarcodeScannerInput` + `useBarcodeScanner`
- Layout: `AppShell` (top bar + header + `SidebarNav` + content; admin only, the counter uses its own `CounterTopBar` from 1.1), `PageHeader`, `SummaryPanel`, `StickyFooterNav`, `EmptyState`
- Selection: `SelectableTile`, `StepperTabs`, `SegmentedToggle`
- Status: `StatusChip`, `StatusBadge` (repair/sale statuses), `InfoBadge` + `InfoMeta` (`Label: value`, see 1.2), `ConnectionIndicator`
- Security: `PinPad` (64px keys, masked boxes, lockout countdown, keyboard parity), `ManagerPinModal`
- Media/print: `SignaturePad`, `PhotoUploader`, `ThermalReceipt80mm` (`data-print="receipt-80mm"`)
- Hooks/providers: `useOnlineStatus`, `ThemeProvider` + `useTheme`, `cn()` and `fieldVariants` in `lib/`

Exports: `@baiki/ui` (components), `@baiki/ui/styles.css` (theme).
