import { sql } from "drizzle-orm";
import { db } from "@baiki/db";
import type { UserRole } from "@baiki/shared";
import { HttpError } from "../lib/errors";
import { verifyPin } from "../lib/pin";
import { pinRateLimiter } from "../lib/rate-limit";

interface Candidate extends Record<string, unknown> {
  id: string;
  role: UserRole;
  pin_hash: string;
}

type Executor = Pick<typeof db, "execute">;

export async function verifyManagerPin(
  outletId: string,
  pin: string,
  executor: Executor = db,
): Promise<{ managerId: string; role: UserRole }> {
  const key = `pin:manager:${outletId}`;
  const attempt = pinRateLimiter.consume(key);
  if (!attempt.allowed) {
    throw new HttpError(429, "PIN_LOCKED", "Too many wrong PINs. Try again later.", {
      retryAfterSeconds: attempt.retryAfterSeconds,
    });
  }
  const candidates = await executor.execute<Candidate>(sql`
    SELECT id, role, pin_hash FROM users
    WHERE status = 'ACTIVE' AND pin_hash IS NOT NULL
      AND (role = 'OWNER' OR (role = 'OUTLET_MANAGER' AND outlet_id = ${outletId}))
    ORDER BY (role = 'OWNER'), id
  `);
  let match: Candidate | null = null;
  for (const c of candidates) {
    if (await verifyPin(pin, c.pin_hash)) {
      match = c;
      break;
    }
  }
  if (candidates.length === 0) await verifyPin(pin, null);
  if (!match) {
    throw new HttpError(403, "INVALID_MANAGER_PIN", "Invalid manager PIN", {
      remainingAttempts: attempt.remainingAttempts,
    });
  }
  pinRateLimiter.succeed(key, attempt.attemptId);
  return { managerId: match.id, role: match.role };
}
