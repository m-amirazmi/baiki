import { z } from "zod/v4";
import { cookieSecrets, isProd } from "./env";

export const TERMINAL_COOKIE = "baiki_terminal_outlet";
export const STAFF_COOKIE = "baiki_staff_session";
/** Set by "lock counter": remembers who locked the screen so only they can unlock it. Cleared by "switch staff". */
export const LOCKED_COOKIE = "baiki_locked_staff";
export const TECH_COOKIE = "baiki_tech_session";
export const TECH_MAX_AGE = 28_800;
export const TECH_COOKIE_BASE = "/api/public/tech-tickets";
export const techCookiePath = (token: string) => `${TECH_COOKIE_BASE}/${token}`;
export const TERMINAL_MAX_AGE = 31_536_000;
export const STAFF_MAX_AGE = 43_200;

/** Every Elysia instance that reads or writes counter cookies must use this exact config (signing is per-instance). */
export const counterCookieConfig = {
  secrets: cookieSecrets,
  sign: [TERMINAL_COOKIE, STAFF_COOKIE, LOCKED_COOKIE],
  httpOnly: true,
  sameSite: "lax" as const,
  secure: isProd,
  path: "/api",
};

/** Tech cookies are scoped per ticket token via `path` at set time; the base path is only a default. */
export const techCookieConfig = {
  secrets: cookieSecrets,
  sign: [TECH_COOKIE],
  httpOnly: true,
  sameSite: "strict" as const,
  secure: isProd,
  path: TECH_COOKIE_BASE,
};

export const techPayloadSchema = z.object({
  v: z.literal(1),
  ticketId: z.uuid(),
  staffId: z.uuid(),
  issuedAt: z.iso.datetime(),
});
export type TechPayload = z.infer<typeof techPayloadSchema>;

export const terminalPayloadSchema = z.object({
  v: z.literal(1),
  terminalId: z.uuid(),
  outletId: z.uuid(),
  boundById: z.uuid(),
  boundAt: z.iso.datetime(),
});
export type TerminalPayload = z.infer<typeof terminalPayloadSchema>;

export const staffPayloadSchema = z.object({
  v: z.literal(1),
  staffId: z.uuid(),
  outletId: z.uuid(),
  terminalId: z.uuid(),
  issuedAt: z.iso.datetime(),
});
export type StaffPayload = z.infer<typeof staffPayloadSchema>;

export function readCookie<T>(schema: z.ZodType<T>, raw: unknown): T | null {
  const result = schema.safeParse(raw);
  return result.success ? result.data : null;
}

export function clearCookieHeader(name: string, path = "/api", sameSite: "Lax" | "Strict" = "Lax"): string {
  return `${name}=; Path=${path}; Max-Age=0; HttpOnly; SameSite=${sameSite}${isProd ? "; Secure" : ""}`;
}
