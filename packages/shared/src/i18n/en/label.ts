/**
 * Approved short labels for badges and tile meta lines, rendered as "Label: value" via `label.pair`.
 * Keep each one or two words; explanations belong in dialogs and hints, not on cards. See `INFO_LABELS`.
 */
export const enLabel = {
  "label.pair": "{label}: {value}",
  "label.warranty": "Warranty",
  "label.rework": "Rework",
  "label.bought": "Bought",
  "label.repaired": "Repaired",
  "label.fixed": "Fixed",
  "label.top": "Top",
  "label.stock": "Stock",
  "label.approved": "Approved",
} as const;
