import { like, sql } from "drizzle-orm";
import type { AnyPgColumn, AnyPgTable } from "drizzle-orm/pg-core";
import type { DbTx } from "@baiki/db";

/** `R-YYMM-` / `S-YYMM-` prefix (UTC). */
export function monthPrefix(letter: "R" | "S", now: Date = new Date()): string {
  const yy = String(now.getUTCFullYear() % 100).padStart(2, "0");
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${letter}-${yy}${mm}-`;
}

/**
 * Next sequential number for `prefix` (e.g. `S-2612-0001`). Serialised per prefix with a
 * transaction-scoped advisory lock (released on commit); call it as late as possible in the tx.
 * Compares the numeric suffix, so it keeps working past 9999.
 */
export async function nextSequenceNumber(
  tx: DbTx,
  column: AnyPgColumn,
  table: AnyPgTable,
  prefix: string,
): Promise<string> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${prefix}))`);
  const [row] = await tx
    .select({ max: sql<number | null>`max(substring(${column} from ${sql.raw(String(prefix.length + 1))})::int)` })
    .from(table)
    .where(like(column, `${prefix}%`));
  const last = row?.max ?? 0;
  return `${prefix}${String(last + 1).padStart(4, "0")}`;
}
