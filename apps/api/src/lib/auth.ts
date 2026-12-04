import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@baiki/db";
import * as schema from "@baiki/db/schema";

const PIN_REGEX = /^\d{4}$/;
const PIN_MAX_ATTEMPTS = 5;
const PIN_WINDOW_MS = 60_000;

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:14000",
  basePath: "/api/auth",
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [
    process.env.ADMIN_ORIGIN ?? "http://localhost:14100",
    process.env.COUNTER_ORIGIN ?? "http://localhost:14200",
    process.env.TRACKER_ORIGIN ?? "http://localhost:14300",
  ],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    usePlural: true,
  }),
  advanced: {
    database: {
      generateId: () => Bun.randomUUIDv7(),
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "frontdesk",
        input: false,
      },
      pinHash: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
      phone: {
        type: "string",
        required: false,
        input: false,
      },
      outletId: {
        type: "string",
        required: false,
        input: false,
      },
      status: {
        type: "string",
        required: false,
        defaultValue: "ACTIVE",
        input: false,
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
export type AuthUser = typeof auth.$Infer.Session.user;

// --- 4-Digit PIN Hashing & Verification ---

export function isValidPinFormat(pin: string): boolean {
  return PIN_REGEX.test(pin);
}

export async function hashPin(pin: string): Promise<string> {
  if (!isValidPinFormat(pin)) {
    throw new Error("PIN must be exactly 4 numeric digits.");
  }

  return Bun.password.hash(pin, { algorithm: "argon2id" });
}

export async function verifyPin(pin: string, pinHash: string | null | undefined): Promise<boolean> {
  if (!pinHash || !isValidPinFormat(pin)) {
    return false;
  }

  return Bun.password.verify(pin, pinHash);
}

// --- Sliding-Window PIN Rate Limiter (Max 5 Failed Attempts / 60s) ---

export interface PinRateLimitStatus {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
}

const failedAttemptsByKey = new Map<string, number[]>();

function getActiveTimestamps(key: string, now: number): number[] {
  const existing = failedAttemptsByKey.get(key);
  if (!existing) return [];

  const cutoff = now - PIN_WINDOW_MS;
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length === 0) {
    failedAttemptsByKey.delete(key);
  } else if (active.length !== existing.length) {
    failedAttemptsByKey.set(key, active);
  }

  return active;
}

export const pinRateLimiter = {
  check(key: string, now = Date.now()): PinRateLimitStatus {
    const active = getActiveTimestamps(key, now);

    if (active.length >= PIN_MAX_ATTEMPTS) {
      const oldestAttempt = active[0]!;
      const retryAfterMs = Math.max(0, oldestAttempt + PIN_WINDOW_MS - now);
      return {
        allowed: false,
        remainingAttempts: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    return {
      allowed: true,
      remainingAttempts: PIN_MAX_ATTEMPTS - active.length,
      retryAfterSeconds: 0,
    };
  },

  recordFailure(key: string, now = Date.now()): PinRateLimitStatus {
    const active = getActiveTimestamps(key, now);
    const updated = [...active, now];
    failedAttemptsByKey.set(key, updated);

    if (updated.length >= PIN_MAX_ATTEMPTS) {
      const oldestAttempt = updated[0]!;
      const retryAfterMs = Math.max(0, oldestAttempt + PIN_WINDOW_MS - now);
      return {
        allowed: false,
        remainingAttempts: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    return {
      allowed: true,
      remainingAttempts: PIN_MAX_ATTEMPTS - updated.length,
      retryAfterSeconds: 0,
    };
  },

  reset(key: string): void {
    failedAttemptsByKey.delete(key);
  },
};
