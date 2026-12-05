import { sql } from "drizzle-orm";
import { db } from "@baiki/db";
import type { CounterStaffDto, UserRole } from "@baiki/shared";
import type { StaffPayload } from "../../lib/cookies";
import { HttpError } from "../../lib/errors";
import { verifyPin } from "../../lib/pin";
import { pinRateLimiter } from "../../lib/rate-limit";
import type { TerminalContext } from "./terminal.service";

const STAFF_SESSION_MS = 12 * 60 * 60 * 1000;

interface Candidate extends Record<string, unknown> {
  id: string;
  name: string;
  role: UserRole;
  outlet_id: string | null;
  pin_hash: string;
}

export async function unlockWithPin(
  terminal: TerminalContext,
  pin: string,
  onlyStaffId?: string,
): Promise<{ staff: CounterStaffDto; payload: StaffPayload }> {
  const key = `pin:terminal:${terminal.terminalId}`;
  const attempt = pinRateLimiter.consume(key);
  if (!attempt.allowed) {
    throw new HttpError(429, "PIN_LOCKED", "Too many wrong PINs. Try again later.", {
      retryAfterSeconds: attempt.retryAfterSeconds,
    });
  }
  const candidates = await db.execute<Candidate>(sql`
    SELECT id, name, role, outlet_id, pin_hash FROM users
    WHERE status = 'ACTIVE' AND pin_hash IS NOT NULL
      AND ((outlet_id = ${terminal.outletId} AND role <> 'OWNER') OR role = 'OWNER')
      ${onlyStaffId ? sql`AND id = ${onlyStaffId}` : sql``}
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
    throw new HttpError(401, "INVALID_PIN", "Invalid PIN", { remainingAttempts: attempt.remainingAttempts });
  }
  pinRateLimiter.succeed(key, attempt.attemptId);
  return {
    staff: { id: match.id, name: match.name, role: match.role, outletId: match.outlet_id },
    payload: {
      v: 1,
      staffId: match.id,
      outletId: terminal.outletId,
      terminalId: terminal.terminalId,
      issuedAt: new Date().toISOString(),
    },
  };
}

export async function resolveStaff(
  terminal: TerminalContext,
  payload: StaffPayload | null,
  now: number = Date.now(),
): Promise<{ staff: CounterStaffDto; expiresAt: string } | null> {
  if (!payload) return null;
  const issued = Date.parse(payload.issuedAt);
  if (Number.isNaN(issued) || now - issued > STAFF_SESSION_MS) return null;
  return loadStaff(terminal, payload, issued);
}

/** Who locked the screen. A lock never expires: it stays until they unlock or someone switches staff. */
export async function resolveLockedStaff(
  terminal: TerminalContext,
  payload: StaffPayload | null,
): Promise<CounterStaffDto | null> {
  if (!payload) return null;
  const resolved = await loadStaff(terminal, payload, Date.parse(payload.issuedAt));
  return resolved?.staff ?? null;
}

async function loadStaff(
  terminal: TerminalContext,
  payload: StaffPayload,
  issued: number,
): Promise<{ staff: CounterStaffDto; expiresAt: string } | null> {
  if (payload.terminalId !== terminal.terminalId || payload.outletId !== terminal.outletId) return null;
  const rows = await db.execute<{ id: string; name: string; role: UserRole; outlet_id: string | null; status: string }>(sql`
    SELECT id, name, role, outlet_id, status FROM users WHERE id = ${payload.staffId} LIMIT 1
  `);
  const u = rows[0];
  if (!u || u.status !== "ACTIVE") return null;
  if (u.role !== "OWNER" && u.outlet_id !== terminal.outletId) return null;
  return {
    staff: { id: u.id, name: u.name, role: u.role, outletId: u.outlet_id },
    expiresAt: new Date(issued + STAFF_SESSION_MS).toISOString(),
  };
}
