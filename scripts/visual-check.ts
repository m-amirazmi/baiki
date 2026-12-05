/**
 * Visual + metric check for apps/counter, driven by Playwright (headless Chromium).
 *
 * Prereqs: `bun run dev` (api :14000, counter :14200) and a seeded DB (`bun run db:seed`).
 * Usage:   bun scripts/visual-check.ts [outDir]      (default outDir: scripts/.out, gitignored)
 *
 * Binds a fresh browser context to KT-HQ as owner, unlocks with FRONTDESK PIN 3333, then screenshots
 * each route in dark/light at 390/820/1440px. Fails (exit 1) when any control is not 48px (xl 56px
 * CTAs and the 40px counter top bar excepted) or a screen shows more than one field surface colour. `bun run test:e2e` runs this too.
 */
import { chromium, type Browser } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import {
  BASE,
  DEFAULT_OUT,
  THEMES,
  VIEWPORTS,
  bindAndUnlockToState,
  fieldSurfaces,
  formatIssues,
  measureControls,
  newContext,
  type ControlIssue,
} from "./lib/browser";

const ROUTES = ["/", "/repairs", "/intake", "/records", "/records?tab=repairs"] as const;

export interface VisualResult {
  issues: ControlIssue[];
  surfaceProblems: string[];
  consoleErrors: string[];
}

async function shootUnauthed(browser: Browser, out: string, issues: ControlIssue[]) {
  for (const theme of THEMES)
    for (const vp of VIEWPORTS) {
      const context = await newContext(browser, theme, vp);
      const page = await context.newPage();
      await page.goto(`${BASE}/bind`);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: join(out, `bind-${vp.name}-${theme}.png`), fullPage: true });
      issues.push(...(await measureControls(page, `/bind @${vp.name} ${theme}`)));
      await context.close();
    }
}

/** Screenshots every route in both themes and three widths; returns the rule violations found. */
export async function runVisualCheck(browser: Browser, out: string): Promise<VisualResult> {
  await mkdir(out, { recursive: true });
  const statePath = join(out, "state.json");
  const result: VisualResult = { issues: [], surfaceProblems: [], consoleErrors: [] };

  await shootUnauthed(browser, out, result.issues);
  await bindAndUnlockToState(browser, statePath, join(out, "pin-lock-desktop-dark.png"));

  for (const theme of THEMES)
    for (const vp of VIEWPORTS) {
      const context = await newContext(browser, theme, vp, statePath);
      const page = await context.newPage();
      page.on("console", (m) => m.type() === "error" && result.consoleErrors.push(`${m.location().url}: ${m.text()}`));
      for (const route of ROUTES) {
        await page.goto(`${BASE}${route}`);
        await page.waitForLoadState("networkidle");
        const name = `${route === "/" ? "home" : route.slice(1).replace(/\?tab=/, "-")}-${vp.name}-${theme}`;
        await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
        result.issues.push(...(await measureControls(page, `${route} @${vp.name} ${theme}`)));
        const surfaces = await fieldSurfaces(page);
        if (surfaces.length > 1) result.surfaceProblems.push(`${route} @${vp.name} ${theme}: ${surfaces.join(" | ")}`);
      }
      await context.close();
    }
  return result;
}

export function reportVisual(result: VisualResult): boolean {
  console.log(`\nControls not 48px (xl=56 excluded): ${result.issues.length}`);
  for (const line of formatIssues(result.issues)) console.log(`  ${line}`);
  console.log(`Screens with more than one field surface colour: ${result.surfaceProblems.length}`);
  for (const line of result.surfaceProblems) console.log(`  ${line}`);
  console.log(`Console errors: ${result.consoleErrors.length}`);
  for (const e of [...new Set(result.consoleErrors)].slice(0, 20)) console.log(`  ${e}`);
  return result.issues.length === 0 && result.surfaceProblems.length === 0;
}

if (import.meta.main) {
  const out = process.argv[2] ?? DEFAULT_OUT;
  const browser = await chromium.launch();
  try {
    const ok = reportVisual(await runVisualCheck(browser, out));
    console.log(`Screenshots: ${out}`);
    process.exitCode = ok ? 0 : 1;
  } finally {
    await browser.close();
  }
}
