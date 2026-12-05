/**
 * Counter top bar controls are 40px (`--nav-control-h`), a documented exception to the 48px rule:
 * navigation is not the operational focus (docs/design-system.md 1.1). `scripts/lib/browser.ts`
 * measures every element carrying this slot at exactly 40px.
 */
export const TOPBAR_SLOT = "topbar-control";

/** Text control (tab, labelled button). */
export const topbarControl = "h-(--nav-control-h) px-3 text-sm [&_svg:not([class*='size-'])]:size-4";

/**
 * Active-tab underline drawn on the bar's edge instead of under the 40px control: the header has 16px
 * padding + 1px border below the tabs, the phone bottom bar 4px + 1px border above them.
 */
export const topbarUnderline = {
  header: "relative after:absolute after:inset-x-0 after:-bottom-[17px] after:h-0.5",
  bottom: "relative after:absolute after:inset-x-0 after:-top-[5px] after:h-0.5",
} as const;
export const topbarUnderlineActive = "after:bg-primary";

/** Square icon-only control. */
export const topbarIcon = "size-(--nav-control-h) px-0 [&_svg:not([class*='size-'])]:size-4";
