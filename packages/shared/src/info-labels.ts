import type { Translator } from "./i18n";

/**
 * The approved vocabulary for "Label: value" badges and tile meta lines (`InfoBadge`, `InfoMeta` in `@baiki/ui`).
 * Reuse one of these before adding a new label; a new one needs `label.<name>` in the EN and MS dictionaries.
 */
export const INFO_LABELS = ["warranty", "rework", "bought", "repaired", "fixed", "top", "stock", "approved"] as const;
export type InfoLabel = (typeof INFO_LABELS)[number];

/** "Warranty: 25 Dec 2026". */
export const formatInfo = (t: Translator, label: InfoLabel, value: string | number): string =>
  t("label.pair", { label: t(`label.${label}`), value });
