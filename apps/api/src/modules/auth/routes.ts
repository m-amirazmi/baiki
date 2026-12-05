import { Elysia } from "elysia";
import {
  apiErrorSchema,
  authMeSchema,
  managerApprovalSchema,
  managerPinVerifySchema,
  okSchema,
  pinUnlockResponseSchema,
  pinUnlockSchema,
  terminalBindResponseSchema,
  terminalBindSchema,
} from "@baiki/shared";
import {
  counterCookieConfig,
  LOCKED_COOKIE,
  readCookie,
  STAFF_COOKIE,
  STAFF_MAX_AGE,
  staffPayloadSchema,
  TERMINAL_COOKIE,
  TERMINAL_MAX_AGE,
  terminalPayloadSchema,
} from "../../lib/cookies";
import { counterOrigins } from "../../lib/env";
import { HttpError } from "../../lib/errors";
import { assertOrigin, getClientIp } from "../../lib/request";
import { guards } from "../../middleware/guards";
import { approveWithManagerPin } from "./manager-approval";
import { resolveLockedStaff, resolveStaff, unlockWithPin } from "./pin.service";
import { bindTerminal, resolveTerminal, toTerminalState } from "./terminal.service";

const tags = ["Counter Auth"];

export const authRoutes = new Elysia({ prefix: "/api/auth", cookie: counterCookieConfig, name: "auth-routes" })
  .use(guards)
  .post(
    "/terminal/bind",
    async ({ body, cookie, request, server, status }) => {
      assertOrigin(request, counterOrigins);
      const { payload, terminal } = await bindTerminal({
        email: body.email,
        password: body.password,
        outletId: body.outletId,
        ip: getClientIp(request, server),
      });
      cookie[TERMINAL_COOKIE]?.set({ value: payload, maxAge: TERMINAL_MAX_AGE });
      cookie[STAFF_COOKIE]?.remove();
      cookie[LOCKED_COOKIE]?.remove();
      return status(200, { terminal });
    },
    {
      body: terminalBindSchema,
      response: {
        200: terminalBindResponseSchema,
        400: apiErrorSchema,
        401: apiErrorSchema,
        403: apiErrorSchema,
        404: apiErrorSchema,
        429: apiErrorSchema,
      },
      detail: { tags, summary: "Bind this terminal to an outlet (owner credentials)" },
    },
  )
  .post(
    "/pin/unlock",
    async ({ body, cookie, request, status }) => {
      assertOrigin(request, counterOrigins);
      const terminal = await resolveTerminal(readCookie(terminalPayloadSchema, cookie[TERMINAL_COOKIE]?.value));
      if (!terminal) {
        throw new HttpError(401, "TERMINAL_NOT_BOUND", "Terminal is not bound to an outlet", {}, [TERMINAL_COOKIE]);
      }
      const locked = await resolveLockedStaff(terminal, readCookie(staffPayloadSchema, cookie[LOCKED_COOKIE]?.value));
      const { staff, payload } = await unlockWithPin(terminal, body.pin, locked?.id);
      cookie[STAFF_COOKIE]?.set({ value: payload, maxAge: STAFF_MAX_AGE });
      cookie[LOCKED_COOKIE]?.remove();
      const expiresAt = new Date(Date.parse(payload.issuedAt) + STAFF_MAX_AGE * 1000).toISOString();
      return status(200, { terminal: toTerminalState(terminal), staff, expiresAt });
    },
    {
      body: pinUnlockSchema,
      response: {
        200: pinUnlockResponseSchema,
        400: apiErrorSchema,
        401: apiErrorSchema,
        403: apiErrorSchema,
        429: apiErrorSchema,
      },
      detail: { tags, summary: "Unlock a shift with a 4-digit staff PIN" },
    },
  )
  .post(
    "/pin/lock",
    async ({ cookie, request, status }) => {
      assertOrigin(request, counterOrigins);
      const terminal = await resolveTerminal(readCookie(terminalPayloadSchema, cookie[TERMINAL_COOKIE]?.value));
      const current = readCookie(staffPayloadSchema, cookie[STAFF_COOKIE]?.value);
      const active = terminal ? await resolveStaff(terminal, current) : null;
      // Only the person who locked it may unlock it. Without a valid session there is nobody to pin the lock to.
      if (current && active) {
        cookie[LOCKED_COOKIE]?.set({ value: { ...current, issuedAt: new Date().toISOString() }, maxAge: TERMINAL_MAX_AGE });
      }
      cookie[STAFF_COOKIE]?.remove();
      return status(200, { ok: true as const });
    },
    {
      response: { 200: okSchema, 403: apiErrorSchema },
      detail: { tags, summary: "Lock the screen: only the current staff can unlock it with their PIN" },
    },
  )
  .post(
    "/pin/switch",
    ({ cookie, request, status }) => {
      assertOrigin(request, counterOrigins);
      cookie[STAFF_COOKIE]?.remove();
      cookie[LOCKED_COOKIE]?.remove();
      return status(200, { ok: true as const });
    },
    {
      response: { 200: okSchema, 403: apiErrorSchema },
      detail: { tags, summary: "Switch staff: clears the staff session and any lock so any staff PIN can sign in. No PIN needed." },
    },
  )
  .post(
    "/terminal/unbind",
    async ({ cookie, request, status }) => {
      assertOrigin(request, counterOrigins);
      const terminal = await resolveTerminal(readCookie(terminalPayloadSchema, cookie[TERMINAL_COOKIE]?.value));
      const active = terminal
        ? await resolveStaff(terminal, readCookie(staffPayloadSchema, cookie[STAFF_COOKIE]?.value))
        : null;
      if (active?.staff.role !== "OWNER") {
        throw new HttpError(403, "FORBIDDEN", "Only the owner can unbind this terminal");
      }
      cookie[TERMINAL_COOKIE]?.remove();
      cookie[STAFF_COOKIE]?.remove();
      cookie[LOCKED_COOKIE]?.remove();
      return status(200, { ok: true as const });
    },
    {
      response: { 200: okSchema, 401: apiErrorSchema, 403: apiErrorSchema },
      detail: { tags, summary: "Owner only: remove the terminal binding and staff session from this device" },
    },
  )
  .get(
    "/me",
    async ({ cookie, status }) => {
      const terminal = await resolveTerminal(readCookie(terminalPayloadSchema, cookie[TERMINAL_COOKIE]?.value));
      if (!terminal) return status(200, { terminal: null, staff: null, staffExpiresAt: null, lockedStaff: null });
      const resolved = await resolveStaff(terminal, readCookie(staffPayloadSchema, cookie[STAFF_COOKIE]?.value));
      if (!resolved && cookie[STAFF_COOKIE]?.value !== undefined) cookie[STAFF_COOKIE].remove();
      const locked = resolved
        ? null
        : await resolveLockedStaff(terminal, readCookie(staffPayloadSchema, cookie[LOCKED_COOKIE]?.value));
      if (!resolved && !locked && cookie[LOCKED_COOKIE]?.value !== undefined) cookie[LOCKED_COOKIE].remove();
      return status(200, {
        terminal: toTerminalState(terminal),
        staff: resolved?.staff ?? null,
        staffExpiresAt: resolved?.expiresAt ?? null,
        lockedStaff: locked,
      });
    },
    {
      response: { 200: authMeSchema },
      detail: { tags, summary: "Current terminal binding and active staff" },
    },
  )
  .post(
    "/manager-pin/verify",
    async ({ body, outletId, status }) => status(200, await approveWithManagerPin(outletId, body.pin)),
    {
      counterAuth: true,
      body: managerPinVerifySchema,
      response: {
        200: managerApprovalSchema,
        400: apiErrorSchema,
        401: apiErrorSchema,
        403: apiErrorSchema,
        429: apiErrorSchema,
      },
      detail: { tags, summary: "Verify a manager/owner PIN for the terminal outlet (discount approval)" },
    },
  );
