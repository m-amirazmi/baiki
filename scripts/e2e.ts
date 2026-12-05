/**
 * End-to-end check for apps/counter (Playwright, headless Chromium). Run: `bun run test:e2e`.
 *
 * Prereqs: Postgres + seeded DB (`bun run db:seed`), API on :14000 and counter on :14200.
 *   Dev servers:   `bun run dev`  (service worker is NOT registered by vite dev, so the SW check is skipped with a warning)
 *   Full incl. SW: `bun run --filter @baiki/counter build && bun run --filter @baiki/counter preview` (serves :14200)
 *                  then `E2E_REQUIRE_SW=1 bun run test:e2e` to make the SW check mandatory.
 * Env: COUNTER_URL, API_URL, E2E_OUT (default scripts/.out, gitignored), E2E_LOCALE=EN|MS (default EN; `bun run test:e2e:all` runs both).
 * Selectors resolve visible text through the shared dictionary (scripts/lib/browser.ts `tr`/`trRx`), so the same flow runs in either locale.
 *
 * Flow: bind -> PIN 3333 -> 6-step intake -> 80mm receipt (pdf + screenshot + QR) -> history -> detail drawer
 * -> wa.me handoff -> returning customer -> warranty rework (list, drawer, tracker badges) -> offline intake (QUEUED, PENDING SYNC) -> reconnect (SYNCED) -> POS (scan, mixed cart, discount PIN,
 * void, offline checkout replay) -> PWA checks -> visual check.
 * Creates tickets named E2E-<run>; they stay in the DB.
 */
import { chromium, expect, type Page } from "@playwright/test";
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
import type { InfoLabel } from "@baiki/shared";
import { API, BASE, DEFAULT_OUT, LOCALE, VIEWPORTS, bindTerminal, fieldSurfaces, measureControls, newContext, tr, trRx, unlockWithPin, type ControlIssue } from "./lib/browser";
import { reportVisual, runVisualCheck } from "./visual-check";

const OUT = process.env.E2E_OUT ?? DEFAULT_OUT;
const RUN = Date.now().toString().slice(-8);
const TECH_PHONE = "60123456789";
const TRACKER = process.env.TRACKER_URL ?? "http://localhost:14300";
const TOKEN_URL = /\/r\/([A-Za-z0-9_-]{32})$/;
/** Element shots of every `Label: value` badge and meta line, for the visual review of docs/design-system.md 1.2. */
const LABELS_OUT = join(OUT, "labels");
const failures: string[] = [];
const issues: ControlIssue[] = [];
const surfaceProblems: string[] = [];

async function step<T>(name: string, page: Page | null, fn: () => Promise<T>): Promise<T> {
  try {
    const value = await fn();
    console.log(`  PASS ${name}`);
    return value;
  } catch (error) {
    console.log(`  FAIL ${name}: ${error instanceof Error ? error.message.split("\n").slice(0, 6).join(" | ") : String(error)}`);
    failures.push(name);
    if (page) await page.screenshot({ path: join(OUT, `fail-${name.replaceAll(/\W+/g, "-")}.png`) }).catch(() => undefined);
    throw error;
  }
}

async function audit(page: Page, where: string) {
  issues.push(...(await measureControls(page, where)));
  const surfaces = await fieldSurfaces(page);
  if (surfaces.length > 1) surfaceProblems.push(`${where}: ${surfaces.join(" | ")}`);
}

/** "Warranty: 25 Dec 2026" in the run's locale, or just the "Warranty:" prefix when the value varies (dates). */
const info = (label: InfoLabel, value?: string): string =>
  tr("label.pair", { label: tr(`label.${label}`), value: value ?? "" }).trim();
const labelShot = (locator: ReturnType<Page["locator"]>, name: string) => locator.screenshot({ path: join(LABELS_OUT, `${name}.png`) });

const next = (page: Page) => page.getByRole("button", { name: trRx("common.continue") }).click();
const outboxState = (page: Page, state: "QUEUED" | "SYNCING" | "SYNCED" | "FAILED") =>
  page.locator(`[data-testid="outbox-state"][data-state="${state}"]`);
const navLink = (page: Page, key: "nav.sell" | "nav.repair" | "nav.records") => page.getByRole("link", { name: trRx(key) }).first();
/** The Repair tab opens on the intake form. */
const openIntake = (page: Page) => navLink(page, "nav.repair").click();
/** Records -> Repairs tab, which opens on the ready-for-pickup queue. */
async function openRepairList(page: Page) {
  await navLink(page, "nav.records").click();
  await page.getByRole("tab", { name: trRx("records.tabRepairs") }).click();
}

/** Tile accessible names include the stats line, so match the model by its exact title text. */
async function pickModel(page: Page, device: string) {
  await page.getByRole("radio").filter({ has: page.getByText(device, { exact: true }) }).click();
}

async function fillIntake(page: Page, phone: string, name: string, device: string) {
  // Customer first: a new number shows the "New customer" state (online) and the name field.
  await page.getByLabel(trRx("intake.whatsappPhone")).fill(phone);
  await page.getByLabel(trRx("intake.customerName")).fill(name);
  await audit(page, "intake step 1");
  await next(page);
  await page.getByRole("radio", { name: /Smartphones/ }).click();
  await audit(page, "intake step 2");
  await next(page);
  await page.getByRole("radio", { name: /Apple/ }).click();
  await pickModel(page, device);
  await next(page);
  await finishIntakeFromIssues(page);
}

/** From the Issues step: pick an issue, sign and accept the T&C, assign the KT technician, review, create. */
async function finishIntakeFromIssues(page: Page, beforeCreate?: () => Promise<void>) {
  await page.getByRole("checkbox", { name: "Screen crack" }).click();
  await expect(page.getByRole("checkbox", { name: "Screen crack" })).toHaveAttribute("aria-checked", "true");
  await page.getByLabel(trRx("intake.issueDetailOptional")).fill(`E2E-${RUN} cracked screen`);
  await audit(page, "intake step 4");
  // Leaving the issues step opens the T&C dialog: sign, tick, accept.
  await next(page);
  const terms = page.getByRole("dialog");
  await expect(terms).toBeVisible();
  const canvas = terms.getByLabel(tr("signature.label"), { exact: true });
  const box = await canvas.boundingBox();
  if (!box) throw new Error("signature canvas not visible");
  await page.mouse.move(box.x + 30, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 100, { steps: 8 });
  await page.mouse.move(box.x + 200, box.y + 50, { steps: 8 });
  await page.mouse.up();
  await terms.getByLabel(tr("intake.termsAccept")).click();
  await audit(page, "intake terms dialog");
  await page.screenshot({ path: join(OUT, "intake-terms-dialog.png") });
  await terms.getByRole("button", { name: trRx("intake.acceptAndContinue") }).click();
  await expect(page.getByAltText(tr("intake.signature"))).toBeVisible();
  await page.getByLabel(tr("intake.searchTechnicians")).fill("KT Tech");
  await page.getByRole("radio", { name: /KT Technician/ }).click();
  await next(page);
  await expect(page.getByText(`Screen crack — E2E-${RUN} cracked screen`).first()).toBeVisible();
  await beforeCreate?.();
  await page.getByRole("button", { name: trRx("intake.createTicket") }).click();
  await expect(page.getByRole("heading", { name: tr("intake.ticketCreated") })).toBeVisible();
}

async function apiGet<T>(page: Page, path: string): Promise<T> {
  return page.evaluate(async ([url]) => {
    const res = await fetch(url as string, { credentials: "include" });
    if (!res.ok) throw new Error(`${url} -> ${res.status}`);
    return res.json();
  }, [`${API}${path}`]) as Promise<T>;
}

async function apiSend<T>(page: Page, method: "POST" | "PATCH", path: string, body: unknown): Promise<T> {
  return page.evaluate(async ([url, verb, payload]) => {
    const res = await fetch(url as string, {
      method: verb as string,
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: payload as string,
    });
    if (!res.ok) throw new Error(`${verb} ${url} -> ${res.status}`);
    return res.json();
  }, [`${API}${path}`, method, JSON.stringify(body)]) as Promise<T>;
}

interface StockItem {
  id: string;
  stock: { outletCode: string; quantity: number }[];
}
const GLASS_BARCODE = "8800000000021";
const glassStock = async (page: Page): Promise<number> => {
  const [item] = await apiGet<StockItem[]>(page, `/api/inventory/items?barcode=${GLASS_BARCODE}`);
  return item?.stock.find((s) => s.outletCode === "KT-HQ")?.quantity ?? Number.NaN;
};
const scanGlass = async (page: Page) => {
  await page.keyboard.type(GLASS_BARCODE, { delay: 5 });
  await page.keyboard.press("Enter");
};
const cartLines = (page: Page) => page.getByTestId("cart-line");
const receiptNumber = async (page: Page, pattern: RegExp): Promise<string> =>
  pattern.exec(await page.locator('[data-print="receipt-80mm"]').innerText())?.[0] ?? "";

async function checkPwa(page: Page) {
  const manifestHref = await page.locator('link[rel="manifest"]').first().getAttribute("href", { timeout: 2000 }).catch(() => null);
  if (!manifestHref) {
    if (process.env.E2E_REQUIRE_SW) throw new Error("no <link rel=manifest> (run against `vite preview`)");
    console.log("  WARN manifest checks skipped: dev server does not inject the manifest (use vite preview + E2E_REQUIRE_SW=1)");
    // Icons and head links are still verifiable on any server.
    for (const icon of ["pwa-192.png", "pwa-512.png", "pwa-maskable-512.png", "apple-touch-icon.png", "favicon-64.png"]) {
      expect((await page.request.get(`${BASE}/${icon}`)).status(), icon).toBe(200);
    }
    return;
  }
  const manifest = (await (await page.request.get(new URL(manifestHref, BASE).href)).json()) as {
    icons: { src: string; sizes: string; type: string; purpose?: string }[];
    display: string;
  };
  expect(manifest.display).toBe("standalone");
  const sizes = manifest.icons.map((i) => i.sizes);
  expect(sizes).toContain("192x192");
  expect(sizes).toContain("512x512");
  expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);
  for (const icon of manifest.icons) {
    const res = await page.request.get(new URL(icon.src, BASE).href);
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/favicon-64.png");
}

async function checkServiceWorker(page: Page): Promise<"registered" | "skipped"> {
  const sw = await page.request.get(`${BASE}/sw.js`);
  const isJs = sw.ok() && (sw.headers()["content-type"] ?? "").includes("javascript");
  if (!isJs) {
    if (process.env.E2E_REQUIRE_SW) throw new Error("no service worker served at /sw.js (run against `vite preview`)");
    console.log("  WARN service worker skipped: dev server does not serve /sw.js (use vite preview + E2E_REQUIRE_SW=1)");
    return "skipped";
  }
  await page.reload();
  const active = await page.evaluate(async () => {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
    ]);
    return Boolean(reg?.active);
  });
  expect(active).toBe(true);
  return "registered";
}

async function main() {
  await mkdir(LABELS_OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await newContext(browser, "dark", VIEWPORTS[2]);
  const page = await context.newPage();
  const consoleErrors: string[] = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  const phone = `01${RUN}`;
  const customer = `E2E Customer ${RUN}`;
  let ticketNumber = "";
  let offlineToken = "";
  let reworkNumber = "";
  let reworkTracking = "";

  try {
    console.log(`E2E against ${BASE} (api ${API})`);
    await step("bind terminal", page, async () => {
      await bindTerminal(page, `E2E-${RUN}`);
      await expect(page.getByTestId("pin-lock")).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", LOCALE.toLowerCase());
    });
    await step("PIN unlock (3333)", page, async () => {
      await unlockWithPin(page, "3333");
    });
    await step("intake 6 steps + create ticket", page, async () => {
      await expect(page.getByRole("button", { name: trRx("nav.tradeIn") })).toBeDisabled();
      const bar = await page.getByTestId("counter-top-bar").boundingBox();
      if (!bar || bar.height > 76) throw new Error(`top bar is ${bar?.height ?? "?"}px tall (max 76)`);
      await openIntake(page);
      await fillIntake(page, phone, customer, "iPhone 14");
      await audit(page, "intake receipt");
    });
    await step("80mm receipt: synced, QR, pdf, screenshot", page, async () => {
      await expect(outboxState(page, "SYNCED")).toBeVisible({ timeout: 20_000 });
      const receipt = page.locator('[data-print="receipt-80mm"]');
      await expect(receipt.locator("svg")).toHaveCount(1);
      const text = (await receipt.innerText()).trim();
      expect(text).toContain(tr("receipt.scanToTrack"));
      expect(text).toContain("Screen crack");
      ticketNumber = /R-\d{4}-\d{4}/.exec(text)?.[0] ?? "";
      if (!ticketNumber) throw new Error("synced receipt has no R-YYMM-XXXX number");
      await receipt.screenshot({ path: join(OUT, "receipt-80mm.png") });
      await page.pdf({ path: join(OUT, "receipt-80mm.pdf"), width: "80mm", printBackground: true });
      const size = (await stat(join(OUT, "receipt-80mm.pdf"))).size;
      if (size < 1000) throw new Error(`receipt pdf too small (${size} bytes)`);
    });
    await step("online receipt QR points at the stored trackingToken", page, async () => {
      const list = await apiGet<{ items: { ticketNumber: string; trackingToken: string }[] }>(page, `/api/repairs?search=${ticketNumber}`);
      const stored = list.items.find((i) => i.ticketNumber === ticketNumber)?.trackingToken;
      if (!stored) throw new Error("ticket not found via API");
      const url = await page.getByTestId("tracking-qr").getAttribute("data-tracking-url");
      expect(url?.endsWith(`/r/${stored}`)).toBe(true);
    });
    await step("global search finds the ticket", page, async () => {
      await page.getByRole("button", { name: tr("search.trigger"), exact: true }).click();
      await page.getByRole("dialog").getByLabel(trRx("search.label")).fill(ticketNumber);
      await expect(page.getByTestId("search-results").getByText(ticketNumber)).toBeVisible({ timeout: 15_000 });
      await audit(page, "global search");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
    await step("repair history + detail drawer", page, async () => {
      await navLink(page, "nav.records").click();
      await page.getByRole("tab", { name: trRx("records.tabRepairs") }).click();
      // The Repairs tab opens on Ready for pickup; search lives under All repairs.
      await page.getByRole("radio", { name: trRx("records.allRepairs") }).click();
      await page.getByLabel(trRx("repairs.searchLabel")).fill(ticketNumber);
      const row = page.getByRole("row", { name: new RegExp(ticketNumber) });
      await expect(row).toBeVisible();
      await audit(page, "repairs");
      await row.click();
      await expect(page.getByRole("dialog").getByText(customer).first()).toBeVisible();
    });
    await step("WhatsApp handoff link contains /t/<techToken>", page, async () => {
      const list = await apiGet<{ items: { id: string; ticketNumber: string }[] }>(page, `/api/repairs?search=${ticketNumber}`);
      const id = list.items.find((i) => i.ticketNumber === ticketNumber)?.id;
      if (!id) throw new Error("ticket not found via API");
      const { techToken } = await apiGet<{ techToken: string }>(page, `/api/repairs/${id}`);
      await page.getByRole("dialog").getByRole("button", { name: trRx("common.technicianHandoff") }).click();
      const href = await page.getByRole("link", { name: trRx("handoff.openWhatsapp") }).getAttribute("href");
      if (!href) throw new Error("no wa.me link");
      expect(href).toMatch(new RegExp(`^https://wa\\.me/${TECH_PHONE}\\?text=`));
      const text = decodeURIComponent(href.split("?text=")[1] ?? "");
      expect(text).toContain(`/t/${techToken}`);
    });
    await step("returning customer: name, open ticket, known device skips to issues", page, async () => {
      for (let i = 0; i < 3 && (await page.getByRole("dialog").count()) > 0; i++) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(400);
      }
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await openIntake(page);
      await page.getByLabel(trRx("intake.whatsappPhone")).fill(phone);
      await expect(page.getByTestId("confirmed-customer-name")).toHaveText(customer, { timeout: 10_000 });
      // The ticket created above is still open at this outlet: warned, and viewable in the drawer.
      const open = page.getByTestId("open-tickets");
      await expect(open).toContainText(ticketNumber);
      await audit(page, "intake customer context");
      await page.screenshot({ path: join(OUT, "intake-returning-customer.png") });
      await open.getByRole("button", { name: trRx("intake.viewTicket") }).first().click();
      await expect(page.getByRole("dialog").getByText(ticketNumber).first()).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await next(page);
      await page.getByTestId("known-device").filter({ hasText: "iPhone 14" }).click();
      await expect(page.getByLabel(trRx("intake.issueDetailOptional"))).toBeVisible();
      await expect(page.getByText(tr("intake.stepCounter", { current: 4, total: 6 }), { exact: true })).toBeVisible();
    });
    await step("seeded customer: purchase + repair history, bought-here device", page, async () => {
      await openRepairList(page);
      await openIntake(page);
      await page.getByLabel(trRx("intake.whatsappPhone")).fill("0137770101");
      await expect(page.getByTestId("confirmed-customer-name")).toHaveText("Zarina Yusof", { timeout: 10_000 });
      await expect(page.getByTestId("customer-history")).toContainText("R-2611-0901");
      await expect(page.getByTestId("customer-history")).toContainText("R-2611-0902");
      await next(page);
      const bought = page.getByTestId("known-device").filter({ hasText: "3825" });
      await expect(bought).toContainText(info("bought"));
      await labelShot(bought, "known-device-bought-warranty");
      const repaired = page.getByTestId("known-device").filter({ hasText: /Galaxy/ });
      await expect(repaired).toContainText(info("repaired"));
      await labelShot(repaired, "known-device-repaired");
      const smartphones = page.getByRole("radio", { name: /Smartphones/ });
      await expect(smartphones).toContainText(info("fixed"));
      await expect(smartphones).toContainText(info("top"));
      await labelShot(smartphones, "device-type-fixed-top");
      await page.screenshot({ path: join(OUT, "intake-known-devices.png") });
    });
    await step("warranty rework: choose rework on the device under warranty, receipt shows the link", page, async () => {
      // Seed: the bought iPhone 13 was repaired on R-2611-0901, completed inside the warranty window.
      const device = page.getByTestId("known-device").filter({ hasText: "3825" });
      await expect(device.getByTestId("known-device-warranty")).toContainText(info("warranty"));
      await device.click();
      const choice = page.getByRole("dialog");
      await expect(choice).toContainText("R-2611-0901");
      await audit(page, "rework choice");
      await page.screenshot({ path: join(OUT, "intake-rework-choice.png") });
      await choice.getByTestId("rework-choice-rework").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByLabel(trRx("intake.issueDetailOptional"))).toBeVisible();
      await finishIntakeFromIssues(page, async () => {
        await expect(page.getByTestId("summary-rework-of")).toHaveText(info("rework", "R-2611-0901"));
        await labelShot(page.getByTestId("summary-rework-of"), "summary-rework");
      });
      await expect(outboxState(page, "SYNCED")).toBeVisible({ timeout: 20_000 });
      const receipt = page.locator('[data-print="receipt-80mm"]');
      const receiptRow = receipt.getByTestId("receipt-rework-of");
      await expect(receiptRow).toContainText(tr("label.rework"));
      await expect(receiptRow).toContainText("R-2611-0901");
      await labelShot(receiptRow, "receipt-rework");
      await receipt.screenshot({ path: join(OUT, "receipt-rework.png") });
      reworkNumber = /R-\d{4}-\d{4}/.exec(await receipt.innerText())?.[0] ?? "";
      reworkTracking = (await page.getByTestId("tracking-qr").getAttribute("data-tracking-url")) ?? "";
      if (!reworkNumber || !TOKEN_URL.test(reworkTracking)) throw new Error("rework receipt has no ticket number or QR");
    });
    await step("phone search starts a repair intake with the number filled in", page, async () => {
      await page.getByRole("button", { name: tr("search.trigger"), exact: true }).click();
      const search = page.getByRole("dialog");
      await search.getByLabel(trRx("search.label")).fill("013-777 0101");
      const row = search.getByTestId("search-customer");
      await expect(row.getByTestId("search-customer-name")).toHaveText("Zarina Yusof", { timeout: 15_000 });
      await audit(page, "search customer row");
      await labelShot(row, "search-customer-row");
      await row.getByRole("button", { name: trRx("search.newRepair") }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByLabel(trRx("intake.whatsappPhone"))).toHaveValue("0137770101");
      await expect(page.getByTestId("confirmed-customer-name")).toHaveText("Zarina Yusof", { timeout: 10_000 });
      await expect(page.getByTestId("customer-history")).toContainText("R-2611-0901");
      await expect(page.getByText(tr("intake.stepCounter", { current: 1, total: 6 }), { exact: true })).toBeVisible();
      expect(new URL(page.url()).searchParams.has("phone")).toBe(false);
      await page.screenshot({ path: join(OUT, "intake-from-search.png") });
    });
    await step("rework badge: repair list row, detail drawer, customer tracker", page, async () => {
      await navLink(page, "nav.records").click();
      await page.getByRole("tab", { name: trRx("records.tabRepairs") }).click();
      await page.getByRole("radio", { name: trRx("records.allRepairs") }).click();
      await page.getByLabel(trRx("repairs.searchLabel")).fill(reworkNumber);
      const row = page.getByRole("row", { name: new RegExp(reworkNumber) });
      await expect(row.getByTestId("list-rework-of")).toHaveText(info("rework", "R-2611-0901"));
      await labelShot(row, "list-rework");
      await row.click();
      const drawer = page.getByRole("dialog");
      await expect(drawer.getByTestId("drawer-rework-of")).toHaveText(info("rework", "R-2611-0901"));
      await labelShot(drawer.getByTestId("drawer-rework-of").locator(".."), "drawer-rework");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const trackerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        const tracker = await trackerContext.newPage();
        await tracker.goto(reworkTracking.replace(/^https?:\/\/[^/]+/, TRACKER));
        const badge = tracker.getByTestId("tracking-rework");
        // A fresh tracker context starts in the tracker's default locale, whatever this run's locale is.
        await expect(badge).toHaveText(/^(Rework|Kerja semula): R-2611-0901$/, { timeout: 15_000 });
        await labelShot(tracker.locator("section").first(), "tracker-rework");
      } finally {
        await trackerContext.close();
      }
      await openRepairList(page);
    });
    await step("offline intake -> QUEUED + PENDING SYNC", page, async () => {
      await openIntake(page);
      await context.setOffline(true);
      await expect(page.getByTestId("connection-dot")).toHaveAttribute("data-state", "OFFLINE");
      await fillIntake(page, `01${RUN.split("").reverse().join("")}`, `E2E Offline ${RUN}`, "iPhone 15 Pro");
      await expect(outboxState(page, "QUEUED")).toBeVisible();
      await expect(page.getByTestId("pending-sync")).toBeVisible();
      await page.screenshot({ path: join(OUT, "offline-queued.png") });
      const url = (await page.getByTestId("tracking-qr").getAttribute("data-tracking-url")) ?? "";
      expect(url).toMatch(TOKEN_URL);
      expect(url).not.toContain("pending");
      offlineToken = TOKEN_URL.exec(url)?.[1] ?? "";
      // The customer scans the offline-printed QR before the outbox syncs: the tracker says "syncing".
      const trackerContext = await browser.newContext();
      try {
        const tracker = await trackerContext.newPage();
        await tracker.goto(`${TRACKER}/r/${offlineToken}`);
        await expect(tracker.getByTestId("tracking-syncing")).toBeVisible({ timeout: 15_000 });
      } finally {
        await trackerContext.close();
      }
    });
    await step("reconnect replays outbox -> SYNCED", page, async () => {
      await context.setOffline(false);
      await expect(outboxState(page, "SYNCED")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId("pending-sync")).toHaveCount(0);
      expect(await page.getByTestId("tracking-qr").getAttribute("data-tracking-url")).toMatch(new RegExp(`/r/${offlineToken}$`));
      await expect(page.getByTestId("reprint-required")).toHaveCount(0);
      const res = await fetch(`${API}/api/public/repairs/${offlineToken}`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { ticketNumber: string };
      expect(body.ticketNumber).toMatch(/^R-\d{4}-\d{4}$/);
      const trackerContext = await browser.newContext();
      try {
        const tracker = await trackerContext.newPage();
        await tracker.goto(`${TRACKER}/r/${offlineToken}`);
        await expect(tracker.getByTestId("tracking-found")).toContainText(body.ticketNumber, { timeout: 15_000 });
      } finally {
        await trackerContext.close();
      }
    });
    let readyId = "";
    let glassBefore = 0;
    let saleNumber = "";
    await step("make the intake ticket READY via API", page, async () => {
      const list = await apiGet<{ items: { id: string; ticketNumber: string }[] }>(page, `/api/repairs?search=${ticketNumber}`);
      readyId = list.items.find((i) => i.ticketNumber === ticketNumber)?.id ?? "";
      const [service] = await apiGet<StockItem[]>(page, "/api/inventory/items?barcode=SRV-DIAG-STD");
      if (!readyId || !service) throw new Error("ticket or SRV-DIAG-STD missing");
      await apiSend(page, "POST", `/api/repairs/${readyId}/items`, { itemId: service.id, quantity: 1 });
      await apiSend(page, "PATCH", `/api/repairs/${readyId}/status`, { status: "DIAGNOSING" });
      await apiSend(page, "PATCH", `/api/repairs/${readyId}/status`, { status: "READY" });
    });
    await step("repair list: Collect & pay puts the ready ticket in the cart", page, async () => {
      await openRepairList(page);
      const row = page.getByTestId("ready-queue").getByRole("row", { name: new RegExp(ticketNumber) });
      await expect(row).toBeVisible({ timeout: 15_000 });
      await audit(page, "repair queue");
      await row.getByRole("button", { name: trRx("search.collectPay") }).click();
      await expect(page.getByTestId("catalog-tile").first()).toBeVisible({ timeout: 15_000 });
      await expect(cartLines(page)).toHaveCount(1);
      await expect(cartLines(page).first()).toContainText(ticketNumber);
      expect(new URL(page.url()).searchParams.has("ticket")).toBe(false);
    });
    await step("POS: barcode scan adds the glass line", page, async () => {
      const stocked = page.getByTestId("catalog-tile").filter({ hasText: info("stock") }).first();
      await expect(stocked).toBeVisible();
      await labelShot(stocked, "pos-tile-stock");
      glassBefore = await glassStock(page);
      await scanGlass(page);
      await expect(cartLines(page)).toHaveCount(2);
      await expect(cartLines(page).filter({ hasText: "RM 25.00" })).toHaveCount(1);
    });
    await step("POS: mixed cart (ready repair + glass), CASH exact, 80mm receipt", page, async () => {
      await page.getByRole("button", { name: tr("pos.exact") }).click();
      await audit(page, "pos cart");
      await page.getByRole("button", { name: tr("pos.completeSale") }).click();
      await expect(page.getByRole("heading", { name: tr("pos.saleComplete") })).toBeVisible();
      await expect(outboxState(page, "SYNCED")).toBeVisible({ timeout: 20_000 });
      saleNumber = await receiptNumber(page, /S-\d{4}-\d{4}/);
      if (!saleNumber) throw new Error("synced sale receipt has no S-YYMM-XXXX number");
      await page.locator('[data-print="receipt-80mm"]').screenshot({ path: join(OUT, "sale-receipt-80mm.png") });
      await page.pdf({ path: join(OUT, "sale-receipt-80mm.pdf"), width: "80mm", printBackground: true });
      const detail = await apiGet<{ status: string }>(page, `/api/repairs/${readyId}`);
      expect(detail.status).toBe("COMPLETED");
      expect(await glassStock(page)).toBe(glassBefore - 1);
      const sales = await apiGet<{ items: { receiptNumber: string }[] }>(page, `/api/sales?search=${saleNumber}`);
      expect(sales.items.map((i) => i.receiptNumber)).toContain(saleNumber);
    });
    await step("POS: discount needs manager PIN 2222 and shows the approver", page, async () => {
      await page.getByTestId("new-sale").click();
      await scanGlass(page);
      await expect(cartLines(page)).toHaveCount(1);
      await page.getByLabel(tr("pos.discount"), { exact: true }).fill("100");
      await page.getByRole("button", { name: tr("pos.discount.apply") }).click();
      await page.keyboard.type("2222");
      await expect(page.getByTestId("discount-approved")).toContainText(info("approved"));
      await labelShot(page.getByTestId("discount-approved"), "pos-discount-approved");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await audit(page, "pos discount");
      await page.getByRole("button", { name: tr("pos.cart.clear") }).click();
      await expect(cartLines(page)).toHaveCount(0);
    });
    await step("sales history + manager-PIN void restores stock and reopens the repair", page, async () => {
      await navLink(page, "nav.records").click();
      await audit(page, "sales");
      const row = page.getByRole("row", { name: new RegExp(saleNumber) });
      await expect(row).toBeVisible({ timeout: 15_000 });
      await row.click();
      await page.getByRole("button", { name: tr("sales.void") }).click();
      await page.getByLabel(tr("sales.voidReason")).fill("E2E void");
      await page.getByRole("button", { name: tr("sales.voidContinue") }).click();
      await page.keyboard.type("2222");
      await expect(page.getByRole("dialog").getByText(tr("status.VOIDED")).first()).toBeVisible({ timeout: 15_000 });
      expect((await apiGet<{ status: string }>(page, `/api/repairs/${readyId}`)).status).toBe("READY");
      expect(await glassStock(page)).toBe(glassBefore);
    });
    await step("offline checkout: queued LOCAL-S receipt, replays to a real S- number", page, async () => {
      for (let i = 0; i < 3 && (await page.getByRole("dialog").count()) > 0; i++) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(400);
      }
      await navLink(page, "nav.sell").click();
      await expect(page.getByTestId("catalog-tile").first()).toBeVisible({ timeout: 15_000 });
      await context.setOffline(true);
      await expect(page.locator('[data-sku="RET-USED-IP13"] button').first()).toBeDisabled();
      await expect(page.getByRole("button", { name: tr("pos.discount.apply") })).toBeDisabled();
      await scanGlass(page);
      await expect(cartLines(page)).toHaveCount(1);
      await page.getByRole("button", { name: tr("pos.exact") }).click();
      await page.getByRole("button", { name: tr("pos.completeSale") }).click();
      await expect(outboxState(page, "QUEUED")).toBeVisible();
      await expect(page.getByTestId("pending-sync")).toBeVisible();
      expect(await receiptNumber(page, /LOCAL-S-[A-Z0-9]{6}/)).not.toBe("");
      await context.setOffline(false);
      await expect(outboxState(page, "SYNCED")).toBeVisible({ timeout: 30_000 });
      const real = await receiptNumber(page, /(?<!LOCAL-)S-\d{4}-\d{4}/);
      if (!real) throw new Error("no server receipt number after sync");
      const sales = await apiGet<{ items: { id: string; receiptNumber: string }[] }>(page, `/api/sales?search=${real}`);
      const id = sales.items.find((i) => i.receiptNumber === real)?.id;
      if (!id) throw new Error("offline sale missing from history");
      await apiSend(page, "POST", `/api/sales/${id}/void`, { reason: "E2E cleanup", managerPin: "2222" });
      expect(await glassStock(page)).toBe(glassBefore);
    });
    await step("locale toggle switches UI and persists across reload", page, async () => {
      const other = LOCALE === "EN" ? "MS" : "EN";
      const switchLanguage = async () => {
        await page.getByRole("button", { name: /^(Staff menu|Menu staf)$/ }).click();
        await page.getByRole("menuitem", { name: /^(Switch language|Tukar bahasa)/ }).click();
      };
      await switchLanguage();
      await expect(page.locator("html")).toHaveAttribute("lang", other.toLowerCase());
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", other.toLowerCase());
      expect(await page.evaluate(() => window.localStorage.getItem("baiki-locale"))).toBe(other);
      await switchLanguage();
      await expect(page.locator("html")).toHaveAttribute("lang", LOCALE.toLowerCase());
    });
    await step("lock counter: only the locker unlocks; switch staff lets anyone in; only owner unbinds", page, async () => {
      const lockScreen = page.getByTestId("pin-lock");
      const openMenu = () => page.getByRole("button", { name: /^(Staff menu|Menu staf)$/ }).click();
      const rebind = page.getByRole("menuitem", { name: tr("shell.rebind") });
      const lock = async () => {
        await page.getByRole("button", { name: tr("shell.lockCounter") }).click();
        await expect(lockScreen).toBeVisible();
      };

      // Front desk locks: the screen names them, a colleague's PIN is rejected, their own PIN unlocks.
      await lock();
      await expect(lockScreen).toContainText("KT Frontdesk");
      await page.keyboard.type("4444");
      await expect(lockScreen.getByRole("alert")).toBeVisible();
      await expect(lockScreen).toBeVisible();
      await page.waitForTimeout(400); // the pad clears itself 150ms after a completed PIN
      await unlockWithPin(page, "3333");

      // Lock again, then anyone switches staff with no PIN and the technician signs in on the same terminal.
      await lock();
      await lockScreen.getByRole("button", { name: tr("shell.switchStaff") }).click();
      await expect(lockScreen).not.toContainText("KT Frontdesk");
      await expect(lockScreen).toContainText(tr("pin.enterPin"));
      await unlockWithPin(page, "4444");

      // Switch staff from the menu logs out but keeps the terminal bound. Non-owners get no Rebind item.
      await openMenu();
      await expect(rebind).toHaveCount(0);
      await page.getByRole("menuitem", { name: tr("shell.switchStaff") }).click();
      await expect(lockScreen).toBeVisible();
      await expect(lockScreen).toContainText(tr("pin.enterPin"));
      await unlockWithPin(page, "2222");
      await openMenu();
      await expect(rebind).toHaveCount(0);
      await page.keyboard.press("Escape");

      // Owner can unbind: both cookies go and the device returns to the bind screen.
      await openMenu();
      await page.getByRole("menuitem", { name: tr("shell.switchStaff") }).click();
      await unlockWithPin(page, "1111");
      await openMenu();
      await rebind.click();
      await page.waitForURL(/\/bind/);
      await expect(page.getByTestId("bind-form")).toBeVisible();
      const me = await page.evaluate(async (api) => (await fetch(`${api}/api/auth/me`, { credentials: "include" })).json(), API);
      expect(me.terminal).toBeNull();
    });
    await step("PWA manifest + icons", page, () => checkPwa(page));
    await step("service worker registers", page, async () => void (await checkServiceWorker(page)));
  } catch {
    // step() already recorded the failure; fall through to the summary.
  }
  await context.close();

  let visualOk = false;
  if (failures.length === 0) {
    console.log("\nVisual check (dark/light x 390/820/1440)");
    visualOk = reportVisual(await runVisualCheck(browser, OUT));
  }
  await browser.close();

  console.log("\nE2E flow control audit (48px / one field surface)");
  console.log(`  controls off 48px: ${issues.length}, multi-surface screens: ${surfaceProblems.length}`);
  for (const i of issues) console.log(`  ${i.where} <${i.tag}> "${i.text}" = ${i.height}px`);
  for (const s of surfaceProblems) console.log(`  ${s}`);
  console.log(`Console errors during flow: ${[...new Set(consoleErrors)].length}`);
  for (const e of [...new Set(consoleErrors)].slice(0, 10)) console.log(`  ${e}`);
  console.log(`Output: ${OUT}`);
  const ok = failures.length === 0 && visualOk && issues.length === 0 && surfaceProblems.length === 0;
  console.log(ok ? "\nE2E PASSED" : `\nE2E FAILED${failures.length ? ` (steps: ${failures.join(", ")})` : ""}`);
  process.exit(ok ? 0 : 1);
}

await main();
