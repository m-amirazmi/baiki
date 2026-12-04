import { setDefaultTimeout } from "bun:test";
import { eq, like, or } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { db } from "@baiki/db";
import { accounts, outlets, users } from "@baiki/db/schema";
import type { UserRole } from "@baiki/shared";
import { app } from "../app";
import { hashPin } from "../lib/pin";
import { credentialRateLimiter, pinRateLimiter } from "../lib/rate-limit";

setDefaultTimeout(60_000);

export const COUNTER_ORIGIN = "http://localhost:14200";
export const TRACKER_ORIGIN = "http://localhost:14300";
export const ADMIN_ORIGIN = "http://localhost:14100";
export const OWNER_EMAIL = "owner@afixgadget.my";
export const OWNER_PASSWORD = "Owner1234!";
export const MANAGER_EMAIL = "manager.kt@afixgadget.my";
export const MANAGER_PASSWORD = "Manager1234!";

let ipCounter = 0;
const ipBase = Math.floor(Math.random() * 200) + 1;
export const uniqueIp = () => `10.${ipBase}.${Math.floor(++ipCounter / 250)}.${(ipCounter % 250) + 1}`;

/** Minimal cookie jar keyed by cookie name; stores raw (still-encoded) values. */
export class Jar {
  private cookies = new Map<string, string>();

  absorb(res: Response): this {
    for (const line of res.headers.getSetCookie()) {
      const [pair = "", ...attrs] = line.split(";");
      const idx = pair.indexOf("=");
      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      const expired = attrs.some((a) => /^\s*max-age=0\s*$/i.test(a)) || value === "";
      if (expired) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return this;
  }

  get(name: string): string | undefined {
    return this.cookies.get(name);
  }

  set(name: string, value: string): this {
    this.cookies.set(name, value);
    return this;
  }

  header(): string {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  clone(): Jar {
    const j = new Jar();
    for (const [k, v] of this.cookies) j.cookies.set(k, v);
    return j;
  }
}

export interface ReqOptions {
  body?: unknown;
  jar?: Jar;
  cookie?: string;
  origin?: string | null;
  ip?: string;
  target?: { handle: (request: Request) => Response | Promise<Response> };
}

export async function req(method: string, path: string, opts: ReqOptions = {}): Promise<Response> {
  const headers: Record<string, string> = { "x-forwarded-for": opts.ip ?? uniqueIp() };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.origin) headers.origin = opts.origin;
  const cookie = opts.cookie ?? opts.jar?.header();
  if (cookie) headers.cookie = cookie;
  const res = await (opts.target ?? app).handle(
    new Request(`http://localhost:14000${path}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    }),
  );
  opts.jar?.absorb(res);
  return res;
}

export async function json<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

export async function outletIdByCode(code: string): Promise<string> {
  const [row] = await db.select({ id: outlets.id }).from(outlets).where(eq(outlets.code, code)).limit(1);
  if (!row) throw new Error(`Outlet ${code} missing (run db:seed)`);
  return row.id;
}

export async function userIdByEmail(email: string): Promise<string> {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (!row) throw new Error(`User ${email} missing (run db:seed)`);
  return row.id;
}

/** Signs in via Better Auth and returns a jar holding the session cookie. */
export async function signIn(email: string, password: string): Promise<Jar> {
  const jar = new Jar();
  const res = await req("POST", "/api/auth/sign-in/email", {
    body: { email, password },
    origin: ADMIN_ORIGIN,
    jar,
  });
  if (res.status !== 200) throw new Error(`signIn failed for ${email}: ${res.status}`);
  return jar;
}

export async function bindTerminal(outletCode: string): Promise<Jar> {
  const jar = new Jar();
  const res = await req("POST", "/api/auth/terminal/bind", {
    body: { email: OWNER_EMAIL, password: OWNER_PASSWORD, outletId: await outletIdByCode(outletCode) },
    origin: COUNTER_ORIGIN,
    jar,
  });
  if (res.status !== 200) throw new Error(`bindTerminal failed: ${res.status}`);
  return jar;
}

export const unlock = (jar: Jar, pin: string, ip?: string) =>
  req("POST", "/api/auth/pin/unlock", { body: { pin }, jar, origin: COUNTER_ORIGIN, ip });

const usedPins = new Set<string>();
export function randomTestPin(): string {
  for (;;) {
    const pin = String(5000 + Math.floor(Math.random() * 5000));
    if (!usedPins.has(pin)) {
      usedPins.add(pin);
      return pin;
    }
  }
}

export interface TempStaff {
  id: string;
  email: string;
  pin: string;
  password: string | null;
}

export async function createTempStaff(opts: {
  role: UserRole;
  outletCode: string | null;
  password?: boolean;
  pin?: string;
}): Promise<TempStaff> {
  const id = Bun.randomUUIDv7();
  const pin = opts.pin ?? randomTestPin();
  const email = `test+${id}@example.test`;
  const password = opts.password ? "TempPass123!" : null;
  await db.insert(users).values({
    id,
    name: `TEST-${opts.role}`,
    email,
    role: opts.role,
    outletId: opts.outletCode === null ? null : await outletIdByCode(opts.outletCode),
    pinHash: await hashPin(pin),
    status: "ACTIVE",
  });
  if (password) {
    await db.insert(accounts).values({
      id: Bun.randomUUIDv7(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: await hashPassword(password),
    });
  }
  return { id, email, pin, password };
}

export async function cleanup(): Promise<void> {
  await db.delete(users).where(or(like(users.email, "test+%@example.test"), like(users.name, "TEST-%")));
}

export async function resetLimiters(): Promise<void> {
  credentialRateLimiter.reset(`bind:email:${OWNER_EMAIL}`);
  for (const email of [OWNER_EMAIL, MANAGER_EMAIL]) {
    pinRateLimiter.reset(`pinset:actor:${await userIdByEmail(email)}`);
  }
  for (const code of ["KT-HQ", "DGN", "KMM", "BSU"]) {
    pinRateLimiter.reset(`pin:manager:${await outletIdByCode(code)}`);
  }
}

export function cookieAttrs(res: Response, name: string): string {
  return res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`)) ?? "";
}

/** All set-cookie lines that clear (Max-Age=0) the named cookie. */
export function cookieClears(res: Response, name: string): boolean {
  return res.headers.getSetCookie().some((c) => c.startsWith(`${name}=`) && /max-age=0/i.test(c));
}

export interface TechReqOptions {
  ip?: string;
  origin?: string | null;
}

export const techReq = (jar: Jar, method: string, path: string, body?: unknown, opts: TechReqOptions = {}) =>
  req(method, path, { jar, body, ip: opts.ip, origin: opts.origin === undefined ? TRACKER_ORIGIN : opts.origin });
