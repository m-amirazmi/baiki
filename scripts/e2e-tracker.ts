/**
 * End-to-end check for apps/tracker (Playwright, headless Chromium). Run: `bun run test:e2e:tracker`.
 *
 * Prereqs: Postgres + seeded DB, RustFS, API :14000, counter :14200 and tracker :14300 (`bun run dev`).
 * Env: TRACKER_URL, COUNTER_URL, API_URL, E2E_OUT, E2E_LOCALE=EN|MS.
 *
 * Flow: counter creates a ticket via the API -> public /r/<token> (phone) shows it, leaks no secrets
 * -> malformed and unknown tokens -> /t/<techToken> wrong PIN -> PIN 4444 unlock (HttpOnly, SameSite tech cookie
 * survives reload) -> AFTER_REPAIR photo to RustFS -> PART add decrements KT-HQ stock, remove restores it
 * -> SERVICE add -> status to READY -> public page shows READY, total and photo -> visual audit.
 * Leaves one READY ticket named E2E-TRACK-<run>.
 */
import { chromium, expect, type Browser, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import {
  API,
  DEFAULT_OUT,
  THEME_KEYS,
  THEMES,
  VIEWPORTS,
  bindTerminal,
  fieldSurfaces,
  formatIssues,
  measureControls,
  newContext,
  tr,
  trRx,
  unlockWithPin,
  type ControlIssue,
} from "./lib/browser";

const TRACKER = process.env.TRACKER_URL ?? "http://localhost:14300";
const OUT = join(process.env.E2E_OUT ?? DEFAULT_OUT, "tracker");
const RUN = Date.now().toString().slice(-8);
const PART_SKU = "PART-IP14-OLED";
const SERVICE_SKU = "SRV-DIAG-STD";
// 1x1 PNG: valid image bytes for the signature data URL and the photo upload.
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const failures: string[] = [];
const issues: ControlIssue[] = [];
const surfaceProblems: string[] = [];
const consoleErrors: string[] = [];

async function step(name: string, page: Page | null, fn: () => Promise<void>): Promise<boolean> {
  try {
    await fn();
    console.log(`  PASS ${name}`);
    return true;
  } catch (error) {
    console.log(`  FAIL ${name}: ${error instanceof Error ? error.message.split("\n").slice(0, 6).join(" | ") : String(error)}`);
    failures.push(name);
    if (page) await page.screenshot({ path: join(OUT, `fail-${name.replaceAll(/\W+/g, "-")}.png`), fullPage: true }).catch(() => undefined);
    return false;
  }
}

async function audit(page: Page, where: string) {
  issues.push(...(await measureControls(page, where)));
  const surfaces = await fieldSurfaces(page);
  if (surfaces.length > 1) surfaceProblems.push(`${where}: ${surfaces.join(" | ")}`);
}

/** Counter-authenticated API call (terminal + staff cookies, counter origin). */
async function counterApi<T>(page: Page, method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  return page.evaluate(
    async ([url, verb, payload]) => {
      const res = await fetch(url as string, {
        method: verb as string,
        credentials: "include",
        headers: payload ? { "content-type": "application/json" } : {},
        body: (payload as string | null) ?? undefined,
      });
      if (!res.ok) throw new Error(`${verb} ${url} -> ${res.status} ${await res.text()}`);
      return res.json();
    },
    [`${API}${path}`, method, body === undefined ? null : JSON.stringify(body)] as const,
  ) as Promise<T>;
}

interface Ticket {
  id: string;
  ticketNumber: string;
  trackingToken: string;
  techToken: string;
}
interface Item {
  id: string;
  name: string;
  stock: { outletCode: string; quantity: number }[];
}

async function createTicket(browser: Browser): Promise<{ ticket: Ticket; partStock: () => Promise<number>; close: () => Promise<void> }> {
  const context = await newContext(browser, "dark", VIEWPORTS[2]);
  const page = await context.newPage();
  await bindTerminal(page, `E2E-TRACK-${RUN}`);
  await unlockWithPin(page, "3333");
  const created = await counterApi<{ id: string }>(page, "POST", "/api/repairs", {
    customer: { name: `E2E Track ${RUN}`, phone: `0137${RUN.slice(-6)}` },
    deviceLabel: "iPhone 14",
    reportedIssue: `E2E-TRACK-${RUN} battery swelling`,
    passcode: "246810",
    customerSignature: `data:image/png;base64,${PNG_B64}`,
    signedAt: new Date().toISOString(),
  });
  const ticket = await counterApi<Ticket>(page, "GET", `/api/repairs/${created.id}`);
  const partStock = async () => {
    const [item] = await counterApi<Item[]>(page, "GET", `/api/inventory/items?barcode=${PART_SKU}`);
    return item?.stock.find((s) => s.outletCode === "KT-HQ")?.quantity ?? Number.NaN;
  };
  return { ticket, partStock, close: () => context.close() };
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  console.log(`Tracker E2E against ${TRACKER} (api ${API})`);
  const { ticket, partStock, close } = await createTicket(browser);
  console.log(`  ticket ${ticket.ticketNumber}`);

  const context = await newContext(browser, "dark", VIEWPORTS[0], undefined, THEME_KEYS.tracker);
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));

  await step("public /r/<token> on a phone shows the ticket", page, async () => {
    await page.goto(`${TRACKER}/r/${ticket.trackingToken}`);
    await expect(page.getByTestId("tracking-ticket-number")).toHaveText(ticket.ticketNumber, { timeout: 15_000 });
    await audit(page, "track intake");
  });
  await step("public endpoint leaks no tech token, passcode or cost", null, async () => {
    const body = await (await fetch(`${API}/api/public/repairs/${ticket.trackingToken}`)).text();
    for (const secret of [ticket.techToken, "246810", "costPriceSen", "techToken", "passcode", "pinHash"]) {
      expect(body.includes(secret), `public payload contains ${secret}`).toBe(false);
    }
  });
  await step("malformed token shows invalid, unknown token shows syncing", page, async () => {
    await page.goto(`${TRACKER}/r/not-a-token`);
    await expect(page.getByTestId("tracking-invalid")).toBeVisible();
    await page.goto(`${TRACKER}/r/${"Zz9".repeat(10)}Q1`);
    await expect(page.getByTestId("tracking-syncing")).toBeVisible({ timeout: 15_000 });
  });

  const techUrl = `${TRACKER}/t/${ticket.techToken}`;
  await step("tech: wrong PIN shows attempts left", page, async () => {
    await page.goto(techUrl);
    await expect(page.getByTestId("tech-unlock")).toBeVisible();
    await audit(page, "tech unlock");
    await page.keyboard.type("9090");
    const remaining = new RegExp(tr("tech.invalidPin", { remaining: "__N__" }).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("__N__", "\\d+"));
    await expect(page.getByTestId("tech-unlock").getByRole("alert")).toHaveText(remaining);
  });
  await step("tech: PIN 4444 unlocks; HttpOnly SameSite cookie survives reload", page, async () => {
    await page.keyboard.type("4444");
    await expect(page.getByTestId("tech-workbench")).toBeVisible({ timeout: 15_000 });
    // The cookie is scoped to this ticket's path, so look it up under that path.
    const cookie = (await context.cookies(`${API}/api/public/tech-tickets/${ticket.techToken}`)).find((c) => c.name === "baiki_tech_session");
    if (!cookie) throw new Error("no baiki_tech_session cookie");
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("Strict");
    await page.reload();
    await expect(page.getByTestId("tech-workbench")).toBeVisible({ timeout: 15_000 });
    await audit(page, "tech workbench");
  });
  await step("tech: AFTER_REPAIR photo uploads to RustFS and loads", page, async () => {
    await page.getByTestId("tech-photos").locator('input[type="file"]').nth(1).setInputFiles({
      name: "after.png",
      mimeType: "image/png",
      buffer: Buffer.from(PNG_B64, "base64"),
    });
    const img = page.getByTestId("tracking-photos").locator("img").first();
    await expect(img).toBeVisible({ timeout: 20_000 });
    const src = await img.getAttribute("src");
    if (!src) throw new Error("gallery image has no src");
    expect((await page.request.get(src)).status()).toBe(200);
  });

  const addItem = async (sku: string) => {
    await page.getByRole("button", { name: trRx("tech.addItem") }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel(tr("tech.searchCatalog")).fill(sku);
    const row = sheet.getByRole("listitem").filter({ hasText: sku });
    await expect(row).toHaveCount(1, { timeout: 10_000 });
    await audit(page, "tech catalog picker");
    await row.getByRole("button", { name: tr("tech.add"), exact: true }).click();
    await expect(sheet).toHaveCount(0);
  };
  let before = 0;
  await step("tech: adding a PART deducts KT-HQ stock, removing it restores", page, async () => {
    before = await partStock();
    await addItem(PART_SKU);
    const lines = page.getByTestId("tech-items").getByRole("listitem");
    await expect(lines).toHaveCount(1);
    expect(await partStock()).toBe(before - 1);
    await lines.first().getByRole("button", { name: tr("tech.remove") }).click();
    await expect(lines).toHaveCount(0);
    expect(await partStock()).toBe(before);
  });
  await step("tech: SERVICE line updates the running total", page, async () => {
    await addItem(SERVICE_SKU);
    await expect(page.getByTestId("tech-items").getByRole("listitem")).toHaveCount(1);
    await expect(page.getByTestId("tech-final-total")).not.toHaveText(/RM\s?0\.00/);
  });
  await step("tech: status DIAGNOSING -> READY", page, async () => {
    for (const status of ["DIAGNOSING", "READY"] as const) {
      await page.getByRole("button", { name: tr("tech.moveTo", { status: tr(`status.${status}`) }), exact: true }).click();
      await expect(page.getByTestId("tech-status")).toContainText(tr(`status.${status}`), { timeout: 10_000 });
    }
    await expect(page.getByTestId("tech-items")).toContainText(tr("tech.itemsLocked"));
  });
  await step("public page reflects READY, total and photo", page, async () => {
    await page.goto(`${TRACKER}/r/${ticket.trackingToken}`);
    await expect(page.getByTestId("tracking-found")).toContainText(tr("status.READY"), { timeout: 15_000 });
    await expect(page.getByTestId("tracking-final-total")).not.toHaveText(/RM\s?0\.00/);
    await expect(page.getByTestId("tracking-photos").locator("img").first()).toBeVisible();
    await audit(page, "track ready");
  });
  const techState = join(OUT, "tech-state.json");
  await context.storageState({ path: techState });
  await context.close();
  await close();

  await step("visual audit (dark/light x 390/820/1440)", null, async () => {
    for (const theme of THEMES)
      for (const vp of VIEWPORTS) {
        const ctx = await newContext(browser, theme, vp, techState, THEME_KEYS.tracker);
        const p = await ctx.newPage();
        p.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
        await p.goto(`${TRACKER}/r/${ticket.trackingToken}`);
        await p.getByTestId("tracking-found").waitFor();
        await p.screenshot({ path: join(OUT, `track-${theme}-${vp.name}.png`), fullPage: true });
        await audit(p, `track ${theme} ${vp.name}`);
        await p.goto(techUrl);
        await p.getByTestId("tech-workbench").waitFor();
        await p.screenshot({ path: join(OUT, `tech-${theme}-${vp.name}.png`), fullPage: true });
        await audit(p, `tech ${theme} ${vp.name}`);
        await ctx.close();
      }
  });
  await browser.close();

  console.log("\nControl audit (48px / one field surface)");
  console.log(`  controls off 48px: ${issues.length}, multi-surface screens: ${surfaceProblems.length}`);
  for (const line of [...new Set(formatIssues(issues))]) console.log(`  ${line}`);
  for (const s of surfaceProblems) console.log(`  ${s}`);
  // 401 from the wrong-PIN step and 404 from the unknown-token step are expected.
  const errors = [...new Set(consoleErrors)].filter((e) => !/status of (401|404)/.test(e));
  console.log(`Console errors: ${errors.length}`);
  for (const e of errors.slice(0, 10)) console.log(`  ${e}`);
  console.log(`Output: ${OUT}`);
  const ok = failures.length === 0 && issues.length === 0 && surfaceProblems.length === 0;
  console.log(ok ? "\nTRACKER E2E PASSED" : `\nTRACKER E2E FAILED${failures.length ? ` (steps: ${failures.join(", ")})` : ""}`);
  process.exit(ok ? 0 : 1);
}

await main();
