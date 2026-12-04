import { z } from "zod/v4";
import { cookieSecrets, isProd } from "./env";

export const TERMINAL_COOKIE = "baiki_terminal_outlet";
export const STAFF_COOKIE = "baiki_staff_session";
export const TERMINAL_MAX_AGE = 31_536_000;
export const STAFF_MAX_AGE = 43_200;

/** Every Elysia instance that reads or writes counter cookies must use this exact config (signing is per-instance). */
export const counterCookieConfig = {
  secrets: cookieSecrets,
  sign: [TERMINAL_COOKIE, STAFF_COOKIE],
  httpOnly: true,
  sameSite: "lax" as const,
  secure: isProd,
  path: "/api",
};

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

export function clearCookieHeader(name: string): string {
  return `${name}=; Path=/api; Max-Age=0; HttpOnly; SameSite=Lax${isProd ? "; Secure" : ""}`;
}
