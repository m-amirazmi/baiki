import { generateRepairToken } from "@baiki/shared";
import { api } from "./api";
import { ApiRequestError, unwrap } from "./api-error";
import { counterDb, type IntakeOutboxEntry, type SaleOutboxEntry } from "./db";
import { classifyReplayError, needsReprint } from "./outbox-policy";

type UpdateSpec = Parameters<typeof counterDb.outbox.update>[1];

/** Dexie cannot narrow an update spec to one member of the entry union; the id already pins the kind. */
const updateIntake = (id: string, changes: Partial<IntakeOutboxEntry>) => counterDb.outbox.update(id, changes as UpdateSpec);

/** "DONE" moves on to the next row; "STOP" ends the loop (network/auth/rate limit, retry later). */
export type ReplayOutcome = "DONE" | "STOP";

const toApiError = (cause: unknown): ApiRequestError =>
  cause instanceof ApiRequestError ? cause : new ApiRequestError({ status: 0, code: "UNKNOWN", message: String(cause) });

async function markFailure(
  entry: IntakeOutboxEntry | SaleOutboxEntry,
  error: ApiRequestError,
): Promise<ReplayOutcome | "REGENERATE"> {
  const decision = classifyReplayError(entry, error);
  if (decision === "REGENERATE") return "REGENERATE";
  const id = entry.clientMutationId;
  if (decision === "RETRY_LATER") {
    await counterDb.outbox.update(id, { status: "QUEUED", error: error.message, errorCode: error.code });
    return "STOP";
  }
  await counterDb.outbox.update(id, { status: "FAILED", error: error.message, errorCode: error.code });
  return "DONE";
}

export async function replayIntake(entry: IntakeOutboxEntry): Promise<ReplayOutcome> {
  const id = entry.clientMutationId;
  await counterDb.outbox.update(id, { status: "SYNCING", attempts: entry.attempts + 1, error: null, errorCode: null });
  try {
    const repair = await unwrap(api.repairs.post(entry.payload));
    await updateIntake(id, {
      status: "SYNCED",
      error: null,
      errorCode: null,
      reprintRequired: needsReprint(entry, repair.trackingToken),
      result: {
        repairId: repair.id,
        ticketNumber: repair.ticketNumber,
        trackingToken: repair.trackingToken,
        techToken: repair.techToken,
      },
    });
    return "DONE";
  } catch (cause) {
    const outcome = await markFailure(entry, toApiError(cause));
    if (outcome !== "REGENERATE") return outcome;
    // Collision: new token, keep clientMutationId, retry. The printed QR is now stale.
    const payload = { ...entry.payload, trackingToken: generateRepairToken() };
    const tokenRegenerations = (entry.tokenRegenerations ?? 0) + 1;
    await updateIntake(id, { payload, reprintRequired: true, tokenRegenerations });
    return replayIntake({ ...entry, payload, reprintRequired: true, tokenRegenerations, attempts: entry.attempts + 1 });
  }
}

export async function replaySale(entry: SaleOutboxEntry): Promise<ReplayOutcome> {
  const id = entry.clientMutationId;
  // Safety net: a discount needs a manager PIN, which is never stored. Never send it without one.
  if (entry.payload.discountAmountSen > 0) {
    await counterDb.outbox.update(id, { status: "FAILED", error: "Manager PIN required", errorCode: "MANAGER_PIN_REQUIRED" });
    return "DONE";
  }
  await counterDb.outbox.update(id, { status: "SYNCING", attempts: entry.attempts + 1, error: null, errorCode: null });
  try {
    const sale = await unwrap(api.sales.post(entry.payload));
    await counterDb.outbox.update(id, {
      status: "SYNCED",
      error: null,
      errorCode: null,
      result: { saleId: sale.id, receiptNumber: sale.receiptNumber, totalAmountSen: sale.totalAmountSen },
    });
    return "DONE";
  } catch (cause) {
    const outcome = await markFailure(entry, toApiError(cause));
    return outcome === "REGENERATE" ? "DONE" : outcome;
  }
}
