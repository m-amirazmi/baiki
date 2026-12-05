import { and, eq, sql } from "drizzle-orm";
import { db, type DbExecutor, type DbTx } from "@baiki/db";
import { repairStatusLogs, repairTickets, shopSettings } from "@baiki/db/schema";
import { REWORK_NOT_ELIGIBLE } from "@baiki/shared";
import { HttpError } from "../../lib/errors";

const DAY_MS = 86_400_000;

/** Always table-qualified: Drizzle leaves columns bare in single-table selects, which would bind to the log's `id`. */
const outerTicketId = sql`${sql.identifier("repair_tickets")}.${sql.identifier("id")}`;

/**
 * When the ticket first reached COMPLETED. A voided pickup sale sends the ticket back to READY, so callers only trust
 * this while the ticket's status is still COMPLETED.
 */
export const completedAtSql = sql<Date | null>`(
  select min(l.created_at) from ${repairStatusLogs} l
  where l.ticket_id = ${outerTicketId} and l.to_status = 'COMPLETED'
)`.mapWith(repairStatusLogs.createdAt);

export const reworkExpiresAt = (completedAt: Date, warrantyDays: number): Date =>
  new Date(completedAt.getTime() + warrantyDays * DAY_MS);

/** `at` (intake time) falls inside `[completedAt, completedAt + warrantyDays]`; 0 days disables rework. */
export const isInsideWarranty = (completedAt: Date, warrantyDays: number, at: Date): boolean =>
  warrantyDays > 0 && at >= completedAt && at <= reworkExpiresAt(completedAt, warrantyDays);

export async function repairWarrantyDays(executor: DbExecutor = db): Promise<number> {
  const [row] = await executor.select({ days: shopSettings.repairWarrantyDays }).from(shopSettings).limit(1);
  return row?.days ?? 0;
}

/** The source ticket must be the same customer's, COMPLETED, and the new intake signed inside its warranty window. */
export async function assertReworkEligible(tx: DbTx, sourceId: string, customerId: string, signedAt: Date): Promise<void> {
  const [source] = await tx
    .select({ status: repairTickets.status, completedAt: completedAtSql })
    .from(repairTickets)
    .where(and(eq(repairTickets.id, sourceId), eq(repairTickets.customerId, customerId)))
    .limit(1);
  const days = await repairWarrantyDays(tx);
  const eligible =
    source !== undefined &&
    source.status === "COMPLETED" &&
    source.completedAt !== null &&
    isInsideWarranty(source.completedAt, days, signedAt);
  if (!eligible) throw new HttpError(409, REWORK_NOT_ELIGIBLE, "Ticket is not eligible for a warranty rework");
}
