import { en, type TranslationKey } from "./en";

/** MS strings taken from (or adapted to match) the legacy `language.tsx`. Everything else needs native review. */
const MS_FROM_LEGACY: readonly TranslationKey[] = [
  "common.close",
  "common.previous",
  "common.continue",
  "common.customer",
  "common.device",
  "common.estimate",
  "common.status",
  "common.imei",
  "common.technician",
  "nav.operations",
  "nav.pos",
  "shell.lockCounter",
  "bind.terminalStatus",
  "bind.terminalActive",
  "status.INTAKE",
  "status.DIAGNOSING",
  "status.WAITING_PARTS",
  "status.COMPLETED",
  "status.CANCELLED",
  "intake.step.device",
  "intake.step.model",
  "intake.step.issue",
  "intake.step.customer",
  "intake.step.terms",
  "intake.step.summary",
  "intake.stepCounter",
  "intake.modelCount.one",
  "intake.modelCount.other",
  "intake.noDeviceTypes",
  "intake.reportedIssue",
  "intake.customerName",
  "intake.signature",
  "intake.terms",
  "intake.reviewTitle",
  "repairs.allStatuses",
  "repairs.statusLog",
];

const legacy = new Set<TranslationKey>(MS_FROM_LEGACY);

/** MS keys written fresh (no legacy equivalent). Flagged for review by a native Bahasa Melayu speaker. */
export const MS_NEEDS_REVIEW: readonly TranslationKey[] = (Object.keys(en) as TranslationKey[]).filter(
  (key) => !legacy.has(key),
);
