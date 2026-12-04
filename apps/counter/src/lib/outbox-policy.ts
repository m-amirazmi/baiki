import { TRACKING_TOKEN_CONFLICT } from "@baiki/shared";
import type { ApiRequestError } from "./api-error";
import type { OutboxEntry } from "./db";

export const MAX_TOKEN_REGENERATIONS = 3;

export type ReplayDecision = "REGENERATE" | "RETRY_LATER" | "FAIL";

type PolicyEntry = Pick<OutboxEntry, "tokenRegenerations">;
type PolicyError = Pick<ApiRequestError, "status" | "code" | "network">;

/** Decides what to do after a failed replay. Pure: no I/O. */
export function classifyReplayError(entry: PolicyEntry, error: PolicyError): ReplayDecision {
  if (error.status === 409 && error.code === TRACKING_TOKEN_CONFLICT) {
    return (entry.tokenRegenerations ?? 0) < MAX_TOKEN_REGENERATIONS ? "REGENERATE" : "FAIL";
  }
  // Offline, locked shift, rate limit, server down: not bad data.
  if (error.network || error.status === 401 || error.status === 429 || error.status >= 500) return "RETRY_LATER";
  return "FAIL";
}

/** True when a printed QR may be stale: already flagged, or the server kept a different token. */
export function needsReprint(
  entry: Pick<OutboxEntry, "reprintRequired" | "payload">,
  returnedToken: string,
): boolean {
  return entry.reprintRequired || returnedToken !== entry.payload.trackingToken;
}
