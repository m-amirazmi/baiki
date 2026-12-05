import { PRICE_CHANGED, TRACKING_TOKEN_CONFLICT } from "@baiki/shared";
import type { ApiRequestError } from "./api-error";
import type { OutboxEntry } from "./db";

export const MAX_TOKEN_REGENERATIONS = 3;

export type ReplayDecision = "REGENERATE" | "RETRY_LATER" | "FAIL";

type PolicyEntry = { kind?: OutboxEntry["kind"]; tokenRegenerations?: number };
type PolicyError = Pick<ApiRequestError, "status" | "code" | "network">;

/** 409 codes the cashier can fix (restock, re-pick, refresh prices) and then retry by hand. */
const FIXABLE_CODES: ReadonlySet<string> = new Set([
  "INSUFFICIENT_STOCK",
  "UNIT_NOT_AVAILABLE",
  "TICKET_NOT_READY",
  "REPAIR_DEPOSIT_EXCEEDS_TOTAL",
  "ITEM_INACTIVE",
  PRICE_CHANGED,
]);

/** Decides what to do after a failed replay. Pure: no I/O. */
export function classifyReplayError(entry: PolicyEntry, error: PolicyError): ReplayDecision {
  if (error.status === 409 && error.code === TRACKING_TOKEN_CONFLICT && entry.kind !== "SALE") {
    return (entry.tokenRegenerations ?? 0) < MAX_TOKEN_REGENERATIONS ? "REGENERATE" : "FAIL";
  }
  // Offline, locked shift, rate limit, server down: not bad data.
  if (error.network || error.status === 401 || error.status === 429 || error.status >= 500) return "RETRY_LATER";
  return "FAIL";
}

/** Whether a FAILED row may show a manual Retry. Unknown (legacy) codes stay retryable. */
export function isManuallyRetryable(code: string | null): boolean {
  return code === null || code === TRACKING_TOKEN_CONFLICT || FIXABLE_CODES.has(code);
}

/** Rows replay only as the staff member who rang them up (legacy rows with no staff replay as anyone). */
export function canReplay(entry: { staffId: string | null }, currentStaffId: string | null): boolean {
  return entry.staffId === null || entry.staffId === currentStaffId;
}

/** True when a printed QR may be stale: already flagged, or the server kept a different token. */
export function needsReprint(
  entry: { reprintRequired: boolean; payload: { trackingToken: string } },
  returnedToken: string,
): boolean {
  return entry.reprintRequired || returnedToken !== entry.payload.trackingToken;
}
