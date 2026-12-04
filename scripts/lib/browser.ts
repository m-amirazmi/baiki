/** Shared Playwright helpers for scripts/visual-check.ts and scripts/e2e.ts. */
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { join } from "node:path";

export const BASE = process.env.COUNTER_URL ?? "http://localhost:14200";
export const API = process.env.API_URL ?? "http://localhost:14000";
export const DEFAULT_OUT = join(import.meta.dir, "..", ".out");
export const OWNER = { email: "owner@afixgadget.my", password: "Owner1234!" };
export const FRONTDESK_PIN = "3333";

export const VIEWPORTS = [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "desktop", width: 1440, height: 900 },
] as const;
export type Viewport = (typeof VIEWPORTS)[number];
export const THEMES = ["dark", "light"] as const;

export interface ControlIssue {
  where: string;
  tag: string;
  slot: string | null;
  text: string;
  height: number;
}

export async function newContext(browser: Browser, theme: string, viewport: Viewport, state?: string) {
  const context = await browser.newContext({ viewport, storageState: state, deviceScaleFactor: 1 });
  await context.addInitScript((t) => window.localStorage.setItem("baiki-counter-theme", t), theme);
  return context;
}

/** Measures buttons, inputs, select triggers and comboboxes. xl CTAs (56px) are the allowed exception. */
export async function measureControls(page: Page, where: string): Promise<ControlIssue[]> {
  const found = await page.evaluate(() => {
    const nodes = document.querySelectorAll<HTMLElement>(
      'button, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), [role=combobox], [data-slot="select-trigger"]',
    );
    return [...nodes]
      .filter((el) => el.offsetParent !== null && el.getAttribute("role") !== "checkbox" && el.getAttribute("role") !== "radio")
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        slot: el.getAttribute("data-slot"),
        xl: el.classList.contains("h-14"),
        text: (el.innerText || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").trim().slice(0, 40),
        height: Math.round(el.getBoundingClientRect().height),
      }));
  });
  return found
    .filter((c) => c.height !== 48 && !(c.xl && c.height === 56))
    .map(({ xl: _xl, ...c }) => ({ where, ...c }));
}

/** Distinct background colours of every visible field surface; the design system allows exactly one. */
export async function fieldSurfaces(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const nodes = document.querySelectorAll<HTMLElement>('input:not([type=checkbox]), textarea, [data-slot="select-trigger"]');
    return [...new Set([...nodes].filter((el) => el.offsetParent !== null).map((el) => getComputedStyle(el).backgroundColor))];
  });
}

export async function bindTerminal(page: Page, terminalName: string) {
  await page.goto(`${BASE}/bind`);
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByLabel("Terminal name").fill(terminalName);
  await page.locator('[data-slot="select-trigger"]').click();
  await page.getByRole("option", { name: /KT-HQ/ }).click();
  await page.getByRole("button", { name: /bind terminal/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/bind"));
}

export async function unlockWithPin(page: Page, pin: string) {
  await page.getByText(/Enter your 4-digit PIN/i).waitFor();
  await page.keyboard.type(pin);
  await page.getByText(/Enter your 4-digit PIN/i).waitFor({ state: "detached" });
}

/** Binds a fresh context as owner, unlocks as FRONTDESK and saves storage (incl. IndexedDB) for later contexts. */
export async function bindAndUnlockToState(browser: Browser, statePath: string, shotPath?: string) {
  const context: BrowserContext = await newContext(browser, "dark", VIEWPORTS[2]);
  const page = await context.newPage();
  await bindTerminal(page, "VISUAL-CHECK");
  await page.getByText(/Enter your 4-digit PIN/i).waitFor();
  if (shotPath) await page.screenshot({ path: shotPath });
  await unlockWithPin(page, FRONTDESK_PIN);
  await context.storageState({ path: statePath, indexedDB: true });
  await context.close();
}

export function formatIssues(issues: ControlIssue[]): string[] {
  return issues.map((i) => `${i.where} <${i.tag}${i.slot ? ` ${i.slot}` : ""}> "${i.text}" = ${i.height}px`);
}
