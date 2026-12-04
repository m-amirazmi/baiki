import { Elysia } from "elysia";
import type { UserRole } from "@baiki/shared";
import {
  counterCookieConfig,
  readCookie,
  STAFF_COOKIE,
  staffPayloadSchema,
  TERMINAL_COOKIE,
  terminalPayloadSchema,
} from "../lib/cookies";
import { adminOrigins, counterOrigins } from "../lib/env";
import { HttpError } from "../lib/errors";
import { assertOrigin } from "../lib/request";
import { getAdminActor, type AdminActor } from "../modules/auth/admin-actor";
import { resolveStaff } from "../modules/auth/pin.service";
import { resolveTerminal } from "../modules/auth/terminal.service";

export type AdminRole = AdminActor["role"];
export type RoleSpec<R extends string> = true | readonly R[];

export function requireRole<R extends string>(role: R, allowed: RoleSpec<R>): void {
  if (allowed === true) return;
  if (!allowed.includes(role)) throw new HttpError(403, "FORBIDDEN", "Insufficient role");
}

interface CookieJar {
  [name: string]: { value?: unknown } | undefined;
}

export async function resolveCounter(cookie: CookieJar, request: Request, roles: RoleSpec<UserRole>) {
  assertOrigin(request, counterOrigins);
  const terminal = await resolveTerminal(readCookie(terminalPayloadSchema, cookie[TERMINAL_COOKIE]?.value));
  if (!terminal) {
    throw new HttpError(401, "TERMINAL_NOT_BOUND", "Terminal is not bound to an outlet", {}, [
      TERMINAL_COOKIE,
      STAFF_COOKIE,
    ]);
  }
  const resolved = await resolveStaff(terminal, readCookie(staffPayloadSchema, cookie[STAFF_COOKIE]?.value));
  if (!resolved) throw new HttpError(401, "STAFF_LOCKED", "Shift is locked", {}, [STAFF_COOKIE]);
  const staff = resolved.staff;
  requireRole(staff.role, roles);
  return { terminal, outletId: terminal.outletId, staff, staffId: staff.id };
}

export async function resolveAdmin(request: Request, roles: RoleSpec<AdminRole>) {
  assertOrigin(request, adminOrigins);
  const actor = await getAdminActor(request.headers);
  requireRole(actor.role, roles);
  return { actor };
}

export const guards = new Elysia({ name: "guards", cookie: counterCookieConfig }).macro({
  counterAuth: (roles: RoleSpec<UserRole>) => ({
    resolve: ({ cookie, request }) => resolveCounter(cookie as CookieJar, request, roles),
  }),
  adminAuth: (roles: RoleSpec<AdminRole>) => ({
    resolve: ({ request }) => resolveAdmin(request, roles),
  }),
});
