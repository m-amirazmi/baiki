/**
 * End-to-end check for apps/admin (Playwright, headless Chromium). Run: `bun run test:e2e:admin`.
 *
 * Prereqs: Postgres + seeded DB (`bun run db:seed`), API on :14000 and admin on :14100 (`bun run dev`).
 * Env: ADMIN_URL, API_URL, E2E_OUT (default scripts/.out), E2E_LOCALE=EN|MS.
 *
 * Flow: route guard -> bad password -> owner sign-in (Better Auth cookie from :14100) -> reload keeps session
 * -> inventory transfer KT-HQ -> DGN via UI (restored via API) -> ledger -> staff create + deactivate
 * -> shop settings edit (restored) -> manager is branch-scoped and settings read-only -> sign-out
 * -> visual audit (dark/light x 390/820/1440, 48px controls, one field surface, modals).
 * Leaves one inactive staff member named "E2E Tech <run>" per run.
 */
import { chromium, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import {
  API,
  DEFAULT_OUT,
  OWNER,
  THEME_KEYS,
  THEMES,
  VIEWPORTS,
  fieldSurfaces,
  formatIssues,
  measureControls,
  newContext,
  tr,
  trRx,
  type ControlIssue,
} from "./lib/browser";

const ADMIN = process.env.ADMIN_URL ?? "http://localhost:14100";
const OUT = join(process.env.E2E_OUT ?? DEFAULT_OUT, "admin");
const RUN = Date.now().toString().slice(-6);
const MANAGER = { email: "manager.kt@afixgadget.my", password: "Manager1234!" };
const GLASS_BARCODE = "8800000000021";
const failures: string[] = [];
const issues: ControlIssue[] = [];
const surfaceProblems: string[] = [];
const consoleErrors: string[] = [];

async function step<T>(name: string, page: Page | null, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    const value = await fn();
    console.log(`  PASS ${name}`);
    return value;
  } catch (error) {
    console.log(`  FAIL ${name}: ${error instanceof Error ? error.message.split("\n").slice(0, 6).join(" | ") : String(error)}`);
    failures.push(name);
    if (page) await page.screenshot({ path: join(OUT, `fail-${name.replaceAll(/\W+/g, "-")}.png`) }).catch(() => undefined);
    return undefined;
  }
}

async function audit(page: Page, where: string) {
  issues.push(...(await measureControls(page, where)));
  const surfaces = await fieldSurfaces(page);
  if (surfaces.length > 1) surfaceProblems.push(`${where}: ${surfaces.join(" | ")}`);
}

/** Fetch from the admin origin so the API treats the call as an admin request (session cookie + Origin). */
async function api<T>(page: Page, method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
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

interface Item {
  id: string;
  sku: string;
  name: string;
  costPriceSen: number | null;
  stock: { outletId: string; outletCode: string; quantity: number }[];
}
const glass = async (page: Page) => {
  const [item] = await api<Item[]>(page, "GET", `/api/inventory/items?barcode=${GLASS_BARCODE}`);
  if (!item) throw new Error("glass item missing (run db:seed)");
  return item;
};
const qty = (item: Item, code: string) => item.stock.find((s) => s.outletCode === code)?.quantity ?? Number.NaN;

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel(trRx("bind.email")).fill(who.email);
  await page.getByLabel(trRx("bind.password")).fill(who.password);
  await page.getByTestId("login-form").getByRole("button", { name: trRx("login.submit") }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function pickOption(page: Page, label: string, option: RegExp | string) {
  await page.getByRole("dialog").getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option }).click();
}

const dialog = (page: Page) => page.getByRole("dialog");
const closeDialogs = async (page: Page) => {
  for (let i = 0; i < 3 && (await dialog(page).count()) > 0; i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
};

async function ownerFlows(browser: Browser, statePath: string) {
  const context = await newContext(browser, "dark", VIEWPORTS[2], undefined, THEME_KEYS.admin);
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));

  await step("unauthenticated / redirects to /login", page, async () => {
    await page.goto(`${ADMIN}/`);
    await page.waitForURL(/\/login/);
    await expect(page.getByTestId("login-form")).toBeVisible();
    await audit(page, "login");
  });
  await step("wrong password shows an error and stays on /login", page, async () => {
    await page.getByLabel(trRx("bind.email")).fill(OWNER.email);
    await page.getByLabel(trRx("bind.password")).fill("wrong-password");
    await page.getByTestId("login-form").getByRole("button", { name: trRx("login.submit") }).click();
    await expect(page.getByTestId("login-form").getByRole("alert")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/login");
  });
  await step("owner sign-in sets an HttpOnly Better Auth cookie that survives reload", page, async () => {
    await signIn(page, OWNER);
    const session = (await context.cookies(API)).find((c) => c.name.includes("session_token"));
    if (!session) throw new Error(`no Better Auth session cookie for ${API}`);
    expect(session.httpOnly).toBe(true);
    expect(["Lax", "Strict"]).toContain(session.sameSite);
    await page.reload();
    await page.waitForLoadState("networkidle");
    expect(new URL(page.url()).pathname).not.toBe("/login");
    const me = await api<{ role: string }>(page, "GET", "/api/admin/me");
    expect(me.role).toBe("OWNER");
    await context.storageState({ path: statePath });
  });
  await step("admin item lookup includes cost price", page, async () => {
    expect((await glass(page)).costPriceSen).not.toBeNull();
  });

  await step("inventory: transfer 1 glass KT-HQ -> DGN through the modal", page, async () => {
    const before = await glass(page);
    await page.goto(`${ADMIN}/inventory`);
    await page.getByRole("button", { name: trRx("inv.transfer") }).first().click();
    await pickOption(page, tr("inv.fromBranch"), /KT-HQ/);
    await pickOption(page, tr("inv.toBranch"), /DGN/);
    await dialog(page).getByLabel(tr("inv.filterItems")).fill(before.sku);
    await pickOption(page, tr("inv.item"), new RegExp(before.sku));
    await audit(page, "transfer modal");
    await dialog(page).getByRole("button", { name: tr("inv.transfer"), exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    const after = await glass(page);
    expect(qty(after, "KT-HQ")).toBe(qty(before, "KT-HQ") - 1);
    expect(qty(after, "DGN")).toBe(qty(before, "DGN") + 1);
    const ktHq = after.stock.find((s) => s.outletCode === "KT-HQ")?.outletId;
    const dgn = after.stock.find((s) => s.outletCode === "DGN")?.outletId;
    await api(page, "POST", "/api/inventory/transfer", { fromOutletId: dgn, toOutletId: ktHq, itemId: after.id, quantity: 1, reason: "E2E restore" });
    expect(qty(await glass(page), "KT-HQ")).toBe(qty(before, "KT-HQ"));
  });
  await step("inventory: ledger lists the transfer", page, async () => {
    await page.getByRole("tab", { name: trRx("inv.tabLedger") }).click();
    await expect(page.getByRole("row", { name: /E2E restore|KT-HQ|DGN/ }).first()).toBeVisible({ timeout: 10_000 });
    await audit(page, "ledger");
  });

  const staffName = `E2E Tech ${RUN}`;
  await step("staff: create a technician at DGN with a PIN", page, async () => {
    await page.goto(`${ADMIN}/staff`);
    await page.getByRole("button", { name: trRx("staff.new") }).click();
    await dialog(page).getByLabel(tr("form.name"), { exact: true }).fill(staffName);
    await pickOption(page, tr("staff.role"), tr("role.TECHNICIAN"));
    await pickOption(page, tr("form.outlet"), /DGN/);
    await dialog(page).getByLabel(tr("staff.whatsapp"), { exact: true }).fill(`019${RUN}1`);
    await audit(page, "staff modal");
    // PINs are unique per branch (inactive staff included), so earlier runs may hold a PIN: retry on conflict.
    for (let attempt = 0; attempt < 6 && (await dialog(page).count()) > 0; attempt++) {
      const pin = String(1000 + Math.floor(Math.random() * 9000));
      await dialog(page).getByLabel(tr("staff.pin"), { exact: true }).fill(pin);
      await dialog(page).getByRole("button", { name: tr("form.save"), exact: true }).click();
      await expect(dialog(page).getByText(tr("adminError.PIN_CONFLICT"))).toBeVisible({ timeout: 3000 }).catch(() => undefined);
    }
    await expect(dialog(page)).toHaveCount(0);
    const row = page.getByRole("row", { name: new RegExp(staffName) });
    await expect(row).toBeVisible();
    await expect(row).toContainText("DGN");
    await expect(row).toContainText(tr("staff.pinSet"));
  });
  await step("staff: deactivate the new technician", page, async () => {
    await page.getByRole("row", { name: new RegExp(staffName) }).click();
    await dialog(page).getByRole("radio", { name: tr("form.inactive"), exact: true }).click();
    await dialog(page).getByRole("button", { name: tr("form.save"), exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByRole("row", { name: new RegExp(staffName) })).toContainText(tr("form.inactive"));
  });

  const issueName = `E2E Issue ${RUN}`;
  type TreeIssues = { slug: string; issues: { name: string }[] }[];
  const watchIssues = async () => {
    const tree = await api<TreeIssues>(page, "GET", "/api/taxonomy/categories?scope=REPAIR");
    return (tree.find((c) => c.slug === "smartwatches")?.issues ?? []).map((i) => i.name);
  };
  await step("repair issues: create one for Smartwatches, then deactivate it", page, async () => {
    await page.goto(`${ADMIN}/catalog`);
    await page.getByRole("tab", { name: tr("catalog.tabIssues") }).click();
    await expect(page.getByRole("row", { name: /screen-crack/ })).toBeVisible();
    await page.getByRole("button", { name: tr("issues.new") }).click();
    await dialog(page).getByLabel(tr("form.name"), { exact: true }).fill(issueName);
    await dialog(page).getByRole("checkbox", { name: "Smartwatches" }).click();
    await audit(page, "repair issue modal");
    await dialog(page).getByRole("button", { name: tr("form.save"), exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    const row = page.getByRole("row", { name: new RegExp(issueName) });
    await expect(row).toContainText(`e2e-issue-${RUN}`);
    await expect(row).toContainText("Smartwatches");
    expect(await watchIssues()).toContain(issueName);
    // Deactivate so repeated runs do not pile issues onto the counter picker.
    await row.click();
    await dialog(page).getByLabel(tr("form.active"), { exact: true }).click();
    await dialog(page).getByRole("button", { name: tr("form.save"), exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByRole("row", { name: new RegExp(issueName) })).toContainText(tr("form.inactive"));
    expect(await watchIssues()).not.toContain(issueName);
  });

  await step("settings: edit the receipt footer and warranty days, then restore them", page, async () => {
    await page.goto(`${ADMIN}/settings`);
    const footer = page.getByLabel(tr("settings.receiptFooter"), { exact: true });
    const warranty = page.getByLabel(tr("settings.repairWarrantyDays"), { exact: true });
    const saveButton = page.getByRole("button", { name: tr("form.save"), exact: true }).first();
    await expect(footer).toBeEnabled({ timeout: 10_000 });
    const original = { footer: await footer.inputValue(), days: await warranty.inputValue() };
    const save = async (value: string, days: string) => {
      await footer.fill(value);
      await warranty.fill(days);
      await saveButton.click();
      await expect(page.getByText(tr("settings.saved"))).toBeVisible();
      const settings = await api<{ receiptFooter: string | null; repairWarrantyDays: number }>(page, "GET", "/api/shop/settings");
      expect(settings.receiptFooter ?? "").toBe(value);
      expect(settings.repairWarrantyDays).toBe(Number(days));
    };
    const warrantyRow = warranty.locator("xpath=ancestor::div[contains(@class, 'grid')][1]");
    await warranty.fill("400");
    await expect(page.getByText(tr("settings.repairWarrantyDaysInvalid"))).toBeVisible();
    await expect(saveButton).toBeDisabled();
    await warrantyRow.screenshot({ path: join(OUT, "settings-warranty-invalid.png") });
    await save(`E2E footer ${RUN}`, "14");
    await warrantyRow.screenshot({ path: join(OUT, "settings-warranty-saved.png") });
    await audit(page, "settings");
    await save(original.footer, original.days);
  });

  await step("sign-out clears the session and the guard redirects", page, async () => {
    await page.goto(`${ADMIN}/inventory`);
    await page.getByRole("button", { name: trRx("shell.signOut") }).click();
    await page.waitForURL(/\/login/);
    await page.goto(`${ADMIN}/inventory`);
    await page.waitForURL(/\/login/);
    const status = await page.evaluate(async (url) => (await fetch(url, { credentials: "include" })).status, `${API}/api/admin/me`);
    expect(status).toBe(401);
  });
  await context.close();
}

async function managerFlow(browser: Browser) {
  const context = await newContext(browser, "light", VIEWPORTS[1], undefined, THEME_KEYS.admin);
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  await step("manager: branch-scoped badge and read-only shop settings", page, async () => {
    await signIn(page, MANAGER);
    await expect(page.locator("header").getByText("KT-HQ", { exact: true }).first()).toBeVisible();
    await page.goto(`${ADMIN}/settings`);
    await expect(page.getByText(tr("settings.ownerOnly"))).toBeVisible();
    await expect(page.getByLabel(tr("settings.receiptFooter"), { exact: true })).toBeDisabled();
    await expect(page.getByLabel(tr("settings.repairWarrantyDays"), { exact: true })).toHaveAttribute("readonly", "");
  });
  await context.close();
}

const ROUTES = ["/inventory", "/catalog", "/staff", "/settings"] as const;
const MODALS: { route: string; button: Parameters<typeof tr>[0] }[] = [
  { route: "/inventory", button: "inv.stockIn" },
  { route: "/inventory", button: "inv.adjust" },
  { route: "/catalog", button: "catalog.newItem" },
];

async function visual(browser: Browser, statePath: string) {
  for (const theme of THEMES)
    for (const vp of VIEWPORTS) {
      const anon: BrowserContext = await newContext(browser, theme, vp, undefined, THEME_KEYS.admin);
      const login = await anon.newPage();
      await login.goto(`${ADMIN}/login`);
      await login.getByTestId("login-form").waitFor();
      await login.screenshot({ path: join(OUT, `login-${theme}-${vp.name}.png`), fullPage: true });
      await audit(login, `login ${theme} ${vp.name}`);
      await anon.close();

      const context = await newContext(browser, theme, vp, statePath, THEME_KEYS.admin);
      const page = await context.newPage();
      page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
      for (const route of ROUTES) {
        await page.goto(`${ADMIN}${route}`);
        await page.waitForLoadState("networkidle");
        await page.screenshot({ path: join(OUT, `${route.slice(1)}-${theme}-${vp.name}.png`), fullPage: true });
        await audit(page, `${route} ${theme} ${vp.name}`);
      }
      for (const modal of MODALS) {
        await page.goto(`${ADMIN}${modal.route}`);
        await page.getByRole("button", { name: trRx(modal.button) }).first().click();
        await dialog(page).waitFor();
        await page.waitForTimeout(250);
        await page.screenshot({ path: join(OUT, `modal-${modal.button}-${theme}-${vp.name}.png`) });
        await audit(page, `modal ${modal.button} ${theme} ${vp.name}`);
        await closeDialogs(page);
      }
      await context.close();
    }
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const statePath = join(OUT, "owner-state.json");
  console.log(`Admin E2E against ${ADMIN} (api ${API})`);
  await ownerFlows(browser, statePath);
  await managerFlow(browser);
  // Sign-out above revoked the saved session, so sign in again for the visual pass.
  const fresh = await newContext(browser, "dark", VIEWPORTS[2], undefined, THEME_KEYS.admin);
  const page = await fresh.newPage();
  await signIn(page, OWNER);
  await fresh.storageState({ path: statePath });
  await fresh.close();
  await step("visual audit (dark/light x 390/820/1440 + modals)", null, () => visual(browser, statePath));
  await browser.close();

  console.log("\nControl audit (48px / one field surface)");
  console.log(`  controls off 48px: ${issues.length}, multi-surface screens: ${surfaceProblems.length}`);
  for (const line of [...new Set(formatIssues(issues))]) console.log(`  ${line}`);
  for (const s of surfaceProblems) console.log(`  ${s}`);
  const errors = [...new Set(consoleErrors)].filter((e) => !/401|Unauthorized/.test(e));
  console.log(`Console errors: ${errors.length}`);
  for (const e of errors.slice(0, 10)) console.log(`  ${e}`);
  console.log(`Output: ${OUT}`);
  const ok = failures.length === 0 && issues.length === 0 && surfaceProblems.length === 0;
  console.log(ok ? "\nADMIN E2E PASSED" : `\nADMIN E2E FAILED${failures.length ? ` (steps: ${failures.join(", ")})` : ""}`);
  process.exit(ok ? 0 : 1);
}

await main();
