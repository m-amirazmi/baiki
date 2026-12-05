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
import { resolveStaff, unlockWithPin } from "./pin.service";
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
      const { staff, payload } = await unlockWithPin(terminal, body.pin);
      cookie[STAFF_COOKIE]?.set({ value: payload, maxAge: STAFF_MAX_AGE });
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
    ({ cookie, request, status }) => {
      assertOrigin(request, counterOrigins);
      cookie[STAFF_COOKIE]?.remove();
      return status(200, { ok: true as const });
    },
    {
      response: { 200: okSchema, 403: apiErrorSchema },
      detail: { tags, summary: "Lock the shift (terminal binding is preserved)" },
    },
  )
  .get(
    "/me",
    async ({ cookie, status }) => {
      const terminal = await resolveTerminal(readCookie(terminalPayloadSchema, cookie[TERMINAL_COOKIE]?.value));
      if (!terminal) return status(200, { terminal: null, staff: null, staffExpiresAt: null });
      const resolved = await resolveStaff(terminal, readCookie(staffPayloadSchema, cookie[STAFF_COOKIE]?.value));
      if (!resolved && cookie[STAFF_COOKIE]?.value !== undefined) cookie[STAFF_COOKIE].remove();
      return status(200, {
        terminal: toTerminalState(terminal),
        staff: resolved?.staff ?? null,
        staffExpiresAt: resolved?.expiresAt ?? null,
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
