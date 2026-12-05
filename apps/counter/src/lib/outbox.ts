import { api } from "./api";
import { unwrap } from "./api-error";
import {
  counterDb,
  type IntakeOutboxEntry,
  type IntakePayload,
  type IntakeReceiptSnapshot,
  type OutboxEntry,
  type SaleOutboxEntry,
  type SaleOutboxResult,
  type SalePayload,
  type SaleReceiptSnapshot,
} from "./db";
import { canReplay } from "./outbox-policy";
import { replayIntake, replaySale } from "./outbox-replay";

let processing = false;

/** Provisional receipt number shown until the server assigns R-YYMM-XXXX. */
export const provisionalTicketNumber = (clientMutationId: string): string =>
  `LOCAL-${clientMutationId.slice(-6).toUpperCase()}`;

/** Provisional sale number shown until the server assigns S-YYMM-XXXX. */
export const provisionalSaleNumber = (clientMutationId: string): string =>
  `LOCAL-S-${clientMutationId.slice(-6).toUpperCase()}`;

const BASE = { status: "QUEUED", attempts: 0, error: null, errorCode: null } as const;

export async function enqueueIntake(
  payload: IntakePayload,
  receipt: IntakeReceiptSnapshot,
  staffId: string,
): Promise<IntakeOutboxEntry> {
  const entry: IntakeOutboxEntry = {
    ...BASE,
    clientMutationId: payload.clientMutationId,
    kind: "REPAIR_INTAKE",
    payload,
    reprintRequired: false,
    receipt,
    provisionalNumber: provisionalTicketNumber(payload.clientMutationId),
    staffId,
    result: null,
    createdAt: Date.now(),
  };
  await counterDb.outbox.add(entry);
  return entry;
}

export async function enqueueSale(
  payload: SalePayload,
  receipt: SaleReceiptSnapshot,
  staffId: string,
): Promise<SaleOutboxEntry> {
  const entry: SaleOutboxEntry = {
    ...BASE,
    clientMutationId: payload.clientMutationId,
    kind: "SALE",
    payload,
    receipt,
    provisionalNumber: provisionalSaleNumber(payload.clientMutationId),
    staffId,
    result: null,
    createdAt: Date.now(),
  };
  await counterDb.outbox.add(entry);
  return entry;
}

/** Records a sale the server already accepted (direct, online-only path). No payload PIN is ever stored. */
export async function recordDirectSale(
  payload: SalePayload,
  receipt: SaleReceiptSnapshot,
  staffId: string,
  result: SaleOutboxResult,
): Promise<void> {
  await counterDb.outbox.put({
    ...BASE,
    status: "SYNCED",
    clientMutationId: payload.clientMutationId,
    kind: "SALE",
    payload,
    receipt,
    provisionalNumber: provisionalSaleNumber(payload.clientMutationId),
    staffId,
    result,
    createdAt: Date.now(),
  });
}

/** Direct (discounted) checkout. The manager PIN lives only in this request body, never in Dexie. */
export async function postDirectSale(payload: SalePayload, managerPin: string) {
  return unwrap(api.sales.post({ ...payload, managerPin }));
}

/** A SYNCING row left behind by a closed tab is replayed; the server is idempotent on clientMutationId. */
export async function resetStuckEntries(): Promise<void> {
  await counterDb.outbox.where("status").equals("SYNCING").modify({ status: "QUEUED" });
}

export async function retryEntry(clientMutationId: string): Promise<void> {
  await counterDb.outbox.update(clientMutationId, { status: "QUEUED", error: null, errorCode: null });
}

/** Requeues a refused warranty rework as a normal repair: no source link in the payload or on the receipt. */
export async function dropReworkLink(clientMutationId: string): Promise<void> {
  await counterDb.outbox.where("clientMutationId").equals(clientMutationId).modify((entry) => {
    if (entry.kind !== "REPAIR_INTAKE") return;
    entry.payload.reworkOfTicketId = null;
    entry.receipt.reworkOfTicketNumber = null;
    entry.status = "QUEUED";
    entry.error = null;
    entry.errorCode = null;
  });
}

/** Owner/manager takes over rows queued by another cashier. */
export async function restampStaff(clientMutationId: string, staffId: string): Promise<void> {
  await counterDb.outbox.update(clientMutationId, { staffId });
}

const replay = (entry: OutboxEntry) => (entry.kind === "SALE" ? replaySale(entry) : replayIntake(entry));

/**
 * Ordered (oldest first) replay of QUEUED entries ringing up as `currentStaffId`.
 * Rows queued by someone else stay QUEUED. Returns how many reached SYNCED.
 */
export async function processOutbox(currentStaffId: string | null): Promise<number> {
  if (processing) return 0;
  processing = true;
  let synced = 0;
  try {
    const queued = await counterDb.outbox.where("status").equals("QUEUED").sortBy("createdAt");
    for (const entry of queued) {
      if (!canReplay(entry, currentStaffId)) continue;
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
