/** Shared Playwright helpers for scripts/visual-check.ts and scripts/e2e.ts. */
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { join } from "node:path";
import { LOCALES, type Locale } from "../../packages/shared/src/enums";
import { dictionaries, type TranslationKey } from "../../packages/shared/src/i18n";

const requested = (process.env.E2E_LOCALE ?? "EN").toUpperCase();
/** UI locale under test: `E2E_LOCALE=EN|MS` (default EN). Selectors resolve visible text through the dictionary. */
export const LOCALE: Locale = LOCALES.find((l) => l === requested) ?? "EN";

/** Visible text for `key` in the locale under test. Only keys without placeholders are used by the scripts. */
export const tr = (key: TranslationKey, params: Record<string, string | number> = {}): string =>
  dictionaries[LOCALE][key].replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));

const escapeRx = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Case-insensitive regex matching the translated text anywhere in an accessible name. */
export const trRx = (key: TranslationKey, params?: Record<string, string | number>): RegExp =>
  new RegExp(escapeRx(tr(key, params)), "i");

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

/** Theme storage key per app (each app's ThemeProvider `storageKey`). */
export const THEME_KEYS = { counter: "baiki-counter-theme", admin: "baiki-admin-theme", tracker: "baiki-tracker-theme" } as const;

export async function newContext(
  browser: Browser,
  theme: string,
  viewport: Viewport,
  state?: string,
  themeKey: string = THEME_KEYS.counter,
) {
  const context = await browser.newContext({ viewport, storageState: state, deviceScaleFactor: 1 });
  await context.addInitScript(([th, loc, key]) => {
    window.localStorage.setItem(key, th);
    // Seed only: the E2E locale-toggle step must be able to change it and survive a reload.
    if (!window.localStorage.getItem("baiki-locale")) window.localStorage.setItem("baiki-locale", loc);
  }, [theme, LOCALE, themeKey]);
  return context;
}

/** Measures buttons, inputs, select triggers and comboboxes. xl CTAs (56px), PinPad keys (>= 64px) and photo thumbnails are the allowed exceptions. */
export async function measureControls(page: Page, where: string): Promise<ControlIssue[]> {
  const found = await page.evaluate(() => {
    const nodes = document.querySelectorAll<HTMLElement>(
      'button, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), [role=combobox], [data-slot="select-trigger"], [data-slot="topbar-control"]',
    );
    return [...nodes]
      .filter((el) => el.offsetParent !== null && el.getAttribute("role") !== "checkbox" && el.getAttribute("role") !== "radio")
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        slot: el.getAttribute("data-slot"),
        xl: el.classList.contains("h-14"),
        // Counter top bar controls are 40px by design (docs/design-system.md 1.1).
        topbar: el.getAttribute("data-slot") === "topbar-control",
        // PinPad keys (>= 64px) and photo thumbnails (image tiles) are deliberately larger than a control.
        exempt:
          (el.getAttribute("data-slot") === "pin-key" && el.getBoundingClientRect().height >= 64) ||
          (el.getAttribute("data-slot") === "photo-thumb" && el.getBoundingClientRect().height >= 48),
        text: (el.innerText || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").trim().slice(0, 40),
        height: Math.round(el.getBoundingClientRect().height),
      }));
  });
  return found
    .filter((c) => (c.topbar ? c.height !== 40 : c.height !== 48 && !(c.xl && c.height === 56) && !c.exempt))
    .map(({ xl: _xl, exempt: _exempt, topbar: _topbar, ...c }) => ({ where, ...c }));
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
  await page.getByLabel(trRx("bind.email")).fill(OWNER.email);
  await page.getByLabel(trRx("bind.password")).fill(OWNER.password);
  await page.getByLabel(trRx("bind.terminalName")).fill(terminalName);
  await page.locator('[data-slot="select-trigger"]').click();
  await page.getByRole("option", { name: /KT-HQ/ }).click();
  await page.getByTestId("bind-form").getByRole("button", { name: trRx("bind.submit") }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/bind"));
}

export async function unlockWithPin(page: Page, pin: string) {
  await page.getByTestId("pin-lock").waitFor();
  await page.keyboard.type(pin);
  await page.getByTestId("pin-lock").waitFor({ state: "detached" });
}

/** Binds a fresh context as owner, unlocks as FRONTDESK and saves storage (incl. IndexedDB) for later contexts. */
export async function bindAndUnlockToState(browser: Browser, statePath: string, shotPath?: string) {
  const context: BrowserContext = await newContext(browser, "dark", VIEWPORTS[2]);
  const page = await context.newPage();
  await bindTerminal(page, "VISUAL-CHECK");
  await page.getByTestId("pin-lock").waitFor();
  if (shotPath) await page.screenshot({ path: shotPath });
  await unlockWithPin(page, FRONTDESK_PIN);
  await context.storageState({ path: statePath, indexedDB: true });
  await context.close();
}

export function formatIssues(issues: ControlIssue[]): string[] {
  return issues.map((i) => `${i.where} <${i.tag}${i.slot ? ` ${i.slot}` : ""}> "${i.text}" = ${i.height}px`);
}
