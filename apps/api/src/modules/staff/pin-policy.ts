import { sql } from "drizzle-orm";
import type { DbTx } from "@baiki/db";
import type { UserRole } from "@baiki/shared";
import { HttpError } from "../../lib/errors";
import { verifyPin } from "../../lib/pin";
import { pinRateLimiter } from "../../lib/rate-limit";

/** Serialises all staff PIN writes so uniqueness checks cannot race. */
export async function lockStaffPins(tx: DbTx): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('baiki:staff-pin'))`);
}

export interface PinCheck {
  pin: string;
  role: UserRole;
  outletId: string | null;
  excludeUserId: string | null;
  actorId: string;
}

/**
 * A PIN must be unique within the set of people who can unlock the same terminal:
 * an outlet's staff plus all owners (an owner's PIN must be unique across everyone).
 * Throws a deliberately generic 409 so the PIN cannot be probed by outcome details.
 */
export async function assertPinAvailable(tx: DbTx, p: PinCheck): Promise<void> {
  const key = `pinset:actor:${p.actorId}`;
  const attempt = pinRateLimiter.consume(key);
  if (!attempt.allowed) {
    throw new HttpError(429, "RATE_LIMITED", "Too many attempts. Try again later.", {
      retryAfterSeconds: attempt.retryAfterSeconds,
    });
  }
  const scope =
    p.role === "owner" || p.outletId === null
      ? sql`TRUE`
      : sql`(outlet_id = ${p.outletId} OR role = 'owner')`;
  const exclude = p.excludeUserId === null ? sql`TRUE` : sql`id <> ${p.excludeUserId}`;
  const rows = await tx.execute<{ pin_hash: string }>(
    sql`SELECT pin_hash FROM users WHERE pin_hash IS NOT NULL AND ${exclude} AND ${scope}`,
  );
  for (const row of rows) {
    if (await verifyPin(p.pin, row.pin_hash)) {
      throw new HttpError(409, "PIN_CONFLICT", "PIN unavailable, choose another");
    }
  }
  pinRateLimiter.succeed(key, attempt.attemptId);
}
