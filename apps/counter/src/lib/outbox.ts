import { api } from "./api";
import { ApiRequestError, unwrap } from "./api-error";
import { generateRepairToken, TRACKING_TOKEN_CONFLICT } from "@baiki/shared";
import { counterDb, type IntakePayload, type IntakeReceiptSnapshot, type OutboxEntry } from "./db";

let processing = false;

/** Provisional receipt number shown until the server assigns R-YYMM-XXXX. */
export const provisionalTicketNumber = (clientMutationId: string): string =>
  `LOCAL-${clientMutationId.slice(-6).toUpperCase()}`;

export async function enqueueIntake(
  payload: IntakePayload,
  receipt: IntakeReceiptSnapshot,
): Promise<OutboxEntry> {
  const entry: OutboxEntry = {
    clientMutationId: payload.clientMutationId,
    kind: "REPAIR_INTAKE",
    payload,
    reprintRequired: false,
    receipt,
    provisionalNumber: provisionalTicketNumber(payload.clientMutationId),
    status: "QUEUED",
    attempts: 0,
    error: null,
    result: null,
    createdAt: Date.now(),
  };
  await counterDb.outbox.add(entry);
  return entry;
}

/** A SYNCING row left behind by a closed tab is replayed; the server is idempotent on clientMutationId. */
export async function resetStuckEntries(): Promise<void> {
  await counterDb.outbox.where("status").equals("SYNCING").modify({ status: "QUEUED" });
}

export async function retryEntry(clientMutationId: string): Promise<void> {
  await counterDb.outbox.update(clientMutationId, { status: "QUEUED", error: null });
}

/** Failures that mean "try again later" (offline, locked shift, rate limit, server down), not "bad data". */
function isTransient(error: ApiRequestError): boolean {
  return error.network || error.status === 401 || error.status === 429 || error.status >= 500;
}

async function replay(entry: OutboxEntry): Promise<"DONE" | "STOP"> {
  const id = entry.clientMutationId;
  await counterDb.outbox.update(id, { status: "SYNCING", attempts: entry.attempts + 1, error: null });
  try {
    const repair = await unwrap(api.repairs.post(entry.payload));
    await counterDb.outbox.update(id, {
      status: "SYNCED",
      error: null,
      reprintRequired: entry.reprintRequired || repair.trackingToken !== entry.payload.trackingToken,
      result: {
        repairId: repair.id,
        ticketNumber: repair.ticketNumber,
        trackingToken: repair.trackingToken,
        techToken: repair.techToken,
      },
    });
    return "DONE";
  } catch (cause) {
    const error = cause instanceof ApiRequestError ? cause : new ApiRequestError({ status: 0, code: "UNKNOWN", message: String(cause) });
    if (error.status === 409 && error.code === TRACKING_TOKEN_CONFLICT && !entry.reprintRequired) {
      // Astronomically unlikely collision: new token, keep clientMutationId, retry once. The printed QR is now stale.
      const payload = { ...entry.payload, trackingToken: generateRepairToken() };
      await counterDb.outbox.update(id, { payload, reprintRequired: true });
      return replay({ ...entry, payload, reprintRequired: true, attempts: entry.attempts + 1 });
    }
    if (isTransient(error)) {
      await counterDb.outbox.update(id, { status: "QUEUED", error: error.message });
      return "STOP";
    }
    await counterDb.outbox.update(id, { status: "FAILED", error: error.message });
    return "DONE";
  }
}

/** Ordered (oldest first) replay of QUEUED entries. Returns how many reached SYNCED. */
export async function processOutbox(): Promise<number> {
  if (processing) return 0;
  processing = true;
  let synced = 0;
  try {
    const queued = await counterDb.outbox.where("status").equals("QUEUED").sortBy("createdAt");
    for (const entry of queued) {
      const outcome = await replay(entry);
      if (outcome === "STOP") break;
      const after = await counterDb.outbox.get(entry.clientMutationId);
      if (after?.status === "SYNCED") synced += 1;
    }
  } finally {
    processing = false;
  }
  return synced;
}
