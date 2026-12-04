import { and, eq } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { db } from "@baiki/db";
import { accounts, outlets, users } from "@baiki/db/schema";
import type { TerminalStateDto } from "@baiki/shared";
import type { TerminalPayload } from "../../lib/cookies";
import { HttpError } from "../../lib/errors";
import { credentialRateLimiter } from "../../lib/rate-limit";

export interface TerminalContext {
  terminalId: string;
  outletId: string;
  outletCode: string;
  outletName: string;
  boundById: string;
  boundAt: string;
}

export function toTerminalState(t: TerminalContext): TerminalStateDto {
  return {
    terminalId: t.terminalId,
    outlet: { id: t.outletId, code: t.outletCode, name: t.outletName },
    boundAt: t.boundAt,
  };
}

let dummyHash: Promise<string> | null = null;
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(`dummy-${Bun.randomUUIDv7()}`);
  return dummyHash;
}

function consumeOrThrow(key: string): number {
  const r = credentialRateLimiter.consume(key);
  if (!r.allowed) {
    throw new HttpError(429, "RATE_LIMITED", "Too many attempts. Try again later.", {
      retryAfterSeconds: r.retryAfterSeconds,
    });
  }
  return r.attemptId;
}

export interface BindParams {
  email: string;
  password: string;
  outletId: string;
  ip: string;
}

export async function bindTerminal(p: BindParams): Promise<{ payload: TerminalPayload; terminal: TerminalStateDto }> {
  const ipKey = `bind:ip:${p.ip}`;
  const emailKey = `bind:email:${p.email}`;
  const ipAttempt = consumeOrThrow(ipKey);
  const emailAttempt = consumeOrThrow(emailKey);

  const [user] = await db
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.email, p.email))
    .limit(1);
  const [account] = user
    ? await db
        .select({ password: accounts.password })
        .from(accounts)
        .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, "credential")))
        .limit(1)
    : [];
  const hash = account?.password ?? (await getDummyHash());
  const valid = await verifyPassword({ hash, password: p.password }).catch(() => false);
  if (!user || !account?.password || !valid) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }
  if (user.status !== "ACTIVE" || user.role !== "OWNER") {
    throw new HttpError(403, "FORBIDDEN", "Only an active owner can bind a terminal");
  }
  const [outlet] = await db
    .select({ id: outlets.id, code: outlets.code, name: outlets.name, isActive: outlets.isActive })
    .from(outlets)
    .where(eq(outlets.id, p.outletId))
    .limit(1);
  if (!outlet?.isActive) throw new HttpError(404, "OUTLET_NOT_FOUND", "Outlet not found");

  credentialRateLimiter.succeed(ipKey, ipAttempt);
  credentialRateLimiter.succeed(emailKey, emailAttempt);

  const payload: TerminalPayload = {
    v: 1,
    terminalId: Bun.randomUUIDv7(),
    outletId: outlet.id,
    boundById: user.id,
    boundAt: new Date().toISOString(),
  };
  const terminal = toTerminalState({
    terminalId: payload.terminalId,
    outletId: outlet.id,
    outletCode: outlet.code,
    outletName: outlet.name,
    boundById: user.id,
    boundAt: payload.boundAt,
  });
  return { payload, terminal };
}

/** Re-validates a terminal cookie payload against the DB on every request. */
export async function resolveTerminal(payload: TerminalPayload | null): Promise<TerminalContext | null> {
  if (!payload) return null;
  const [row] = await db
    .select({ code: outlets.code, name: outlets.name, isActive: outlets.isActive })
    .from(outlets)
    .where(eq(outlets.id, payload.outletId))
    .limit(1);
  if (!row?.isActive) return null;
  const [owner] = await db
    .select({ role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, payload.boundById))
    .limit(1);
  if (owner?.role !== "OWNER" || owner.status !== "ACTIVE") return null;
  return {
    terminalId: payload.terminalId,
    outletId: payload.outletId,
    outletCode: row.code,
    outletName: row.name,
    boundById: payload.boundById,
    boundAt: payload.boundAt,
  };
}
