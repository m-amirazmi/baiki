/**
 * Sliding-window PIN rate limiter. State is in-memory and PER-PROCESS.
 *
 * Key formats:
 *   pin:terminal:<outletId>   counter shift unlock
 *   pin:tech:<techToken>      tech workbench unlock
 *   pin:manager:<outletId>    manager PIN override
 *   pin:ip:<ip>               per-client IP
 */
export interface PinRateLimiterOptions {
  maxAttempts?: number;
  windowMs?: number;
  lockoutMs?: number;
}

export interface ConsumeResult {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
  attemptId: number;
}

interface Entry {
  attempts: { id: number; at: number }[];
  lockedUntil: number;
}

export function createPinRateLimiter(options: PinRateLimiterOptions = {}) {
  const { maxAttempts = 5, windowMs = 60_000, lockoutMs = 60_000 } = options;
  const entries = new Map<string, Entry>();
  let nextId = 1;

  function consume(key: string, now: number = Date.now()): ConsumeResult {
    let entry = entries.get(key);
    if (!entry) {
      entry = { attempts: [], lockedUntil: 0 };
      entries.set(key, entry);
    }
    if (now < entry.lockedUntil) {
      return {
        allowed: false,
        remainingAttempts: 0,
        retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
        attemptId: 0,
      };
    }
    entry.attempts = entry.attempts.filter((a) => a.at > now - windowMs);
    const id = nextId++;
    entry.attempts.push({ id, at: now });
    if (entry.attempts.length >= maxAttempts) {
      entry.lockedUntil = now + lockoutMs;
    }
    return {
      allowed: true,
      remainingAttempts: Math.max(0, maxAttempts - entry.attempts.length),
      retryAfterSeconds: 0,
      attemptId: id,
    };
  }

  function succeed(key: string, attemptId: number): void {
    const entry = entries.get(key);
    if (!entry) return;
    entry.attempts = entry.attempts.filter((a) => a.id !== attemptId);
    if (entry.attempts.length < maxAttempts) entry.lockedUntil = 0;
    if (entry.attempts.length === 0 && entry.lockedUntil === 0) entries.delete(key);
  }

  function reset(key: string): void {
    entries.delete(key);
  }

  function sweep(now: number = Date.now()): void {
    for (const [key, entry] of entries) {
      entry.attempts = entry.attempts.filter((a) => a.at > now - windowMs);
      if (entry.attempts.length === 0 && now >= entry.lockedUntil) entries.delete(key);
    }
  }

  return {
    consume,
    succeed,
    reset,
    sweep,
    get size() {
      return entries.size;
    },
  };
}

export const pinRateLimiter = createPinRateLimiter();

const timer = setInterval(() => pinRateLimiter.sweep(), 60_000);
timer.unref();
