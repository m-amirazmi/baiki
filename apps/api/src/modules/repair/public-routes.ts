import { Elysia } from "elysia";
import {
  addRepairItemSchema,
  addTechAttachmentSchema,
  apiErrorSchema,
  okSchema,
  presignUploadResponseSchema,
  publicRepairSchema,
  repairStatusUpdateSchema,
  techCatalogQuerySchema,
  techCatalogResultSchema,
  techLineParamsSchema,
  techPresignSchema,
  techTicketSchema,
  techTokenParamsSchema,
  techUnlockResponseSchema,
  techUnlockSchema,
  trackingTokenParamsSchema,
} from "@baiki/shared";
import { TECH_COOKIE, TECH_MAX_AGE, techCookieConfig, techCookiePath } from "../../lib/cookies";
import { trackerOrigins } from "../../lib/env";
import { buildObjectKey } from "../../lib/object-key";
import { assertOrigin, getClientIp } from "../../lib/request";
import { presignUpload } from "../../lib/storage";
import { getPublicRepair } from "./public.service";
import {
  getTechTicket,
  resolveTechSession,
  searchTechCatalog,
  techExpiresAt,
  unlockTech,
} from "./tech.service";
import { addAttachment, addItem, assertOpen, removeItem, updateStatus } from "./workbench.service";

const tags = ["Repair Public"];
const err = apiErrorSchema;
const errs = { 400: err, 401: err, 403: err, 404: err, 409: err } as const;

interface CookieJar {
  [name: string]: { value?: unknown } | undefined;
}

export const repairPublicRoutes = new Elysia({ prefix: "/public", name: "repair-public-routes", cookie: techCookieConfig })
  .macro({
    techAuth: (enabled: true) => ({
      resolve: async ({ cookie, request, params }) => {
        void enabled;
        assertOrigin(request, trackerOrigins);
        const token = (params as { techToken?: string }).techToken ?? "";
        return { tech: await resolveTechSession(token, (cookie as CookieJar)[TECH_COOKIE]?.value) };
      },
    }),
  })
  .get(
    "/repairs/:trackingToken",
    async ({ params, set, status }) => {
      set.headers["cache-control"] = "no-store";
      return status(200, await getPublicRepair(params.trackingToken));
    },
    {
      params: trackingTokenParamsSchema,
      response: { 200: publicRepairSchema, 400: err, 404: err },
      detail: { tags, summary: "Public customer repair status (login-free)" },
    },
  )
  .post(
    "/tech-tickets/:techToken/unlock",
    async ({ params, body, cookie, request, server, status }) => {
      assertOrigin(request, trackerOrigins);
      const { ticket, staff, payload } = await unlockTech(params.techToken, body.pin, getClientIp(request, server));
      cookie[TECH_COOKIE]?.set({
        value: payload,
        maxAge: TECH_MAX_AGE,
        path: techCookiePath(params.techToken),
        sameSite: "strict",
      });
      return status(200, {
        ticket: await getTechTicket(ticket.id, staff.role),
        staff,
        expiresAt: techExpiresAt(payload.issuedAt),
      });
    },
    {
      params: techTokenParamsSchema,
      body: techUnlockSchema,
      response: { 200: techUnlockResponseSchema, 400: err, 401: err, 403: err, 404: err, 409: err, 429: err },
      detail: { tags, summary: "Unlock a tech workbench ticket with a staff PIN" },
    },
  )
  .post(
    "/tech-tickets/:techToken/lock",
    ({ params, cookie, request, status }) => {
      assertOrigin(request, trackerOrigins);
      const c = cookie[TECH_COOKIE];
      c?.set({ path: techCookiePath(params.techToken), sameSite: "strict" });
      c?.remove();
      return status(200, { ok: true as const });
    },
    {
      params: techTokenParamsSchema,
      response: { 200: okSchema, 400: err, 403: err },
      detail: { tags, summary: "Lock the tech workbench" },
    },
  )
  .get(
    "/tech-tickets/:techToken",
    async ({ tech, status }) => status(200, await getTechTicket(tech.ticket.id, tech.staff.role)),
    {
      techAuth: true,
      params: techTokenParamsSchema,
      response: { 200: techTicketSchema, 400: err, 401: err, 403: err, 404: err },
      detail: { tags, summary: "Tech workbench ticket view" },
    },
  )
  .get(
    "/tech-tickets/:techToken/catalog",
    async ({ tech, query, status }) => status(200, await searchTechCatalog(tech.ticket.outletId, query)),
    {
      techAuth: true,
      params: techTokenParamsSchema,
      query: techCatalogQuerySchema,
      response: { 200: techCatalogResultSchema, 400: err, 401: err, 403: err, 404: err },
      detail: { tags, summary: "Search PART/SERVICE items with stock at the ticket outlet" },
    },
  )
  .post(
    "/tech-tickets/:techToken/attachments/presign",
    async ({ tech, body, status }) => {
      assertOpen(tech.ticket);
      return status(200, await presignUpload(buildObjectKey("repairs", body.fileName), body.contentType));
    },
    {
      techAuth: true,
      params: techTokenParamsSchema,
      body: techPresignSchema,
      response: { 200: presignUploadResponseSchema, ...errs },
      detail: { tags, summary: "Presign a repair photo upload (folder fixed to repairs)" },
    },
  )
  .patch(
    "/tech-tickets/:techToken/status",
    async ({ tech, body, status }) => {
      await updateStatus(tech.ticket.id, tech.actor, body);
      return status(200, await getTechTicket(tech.ticket.id, tech.staff.role));
    },
    {
      techAuth: true,
      params: techTokenParamsSchema,
      body: repairStatusUpdateSchema,
      response: { 200: techTicketSchema, ...errs },
      detail: { tags, summary: "Advance status and/or edit diagnostic notes" },
    },
  )
  .post(
    "/tech-tickets/:techToken/attachments",
    async ({ tech, body, status }) => {
      await addAttachment(tech.ticket.id, tech.actor, body);
      return status(201, await getTechTicket(tech.ticket.id, tech.staff.role));
    },
    {
      techAuth: true,
      params: techTokenParamsSchema,
      body: addTechAttachmentSchema,
      response: { 201: techTicketSchema, ...errs },
      detail: { tags, summary: "Attach a DIAGNOSTIC / AFTER_REPAIR photo" },
    },
  )
  .post(
    "/tech-tickets/:techToken/items",
    async ({ tech, body, status }) => {
      await addItem(tech.ticket.id, tech.actor, body);
      return status(201, await getTechTicket(tech.ticket.id, tech.staff.role));
    },
    {
      techAuth: true,
      params: techTokenParamsSchema,
      body: addRepairItemSchema,
      response: { 201: techTicketSchema, ...errs },
      detail: { tags, summary: "Add a PART (consumes stock) or SERVICE line" },
    },
  )
  .delete(
    "/tech-tickets/:techToken/items/:lineId",
    async ({ tech, params, status }) => {
      await removeItem(tech.ticket.id, tech.actor, params.lineId);
      return status(200, await getTechTicket(tech.ticket.id, tech.staff.role));
    },
    {
      techAuth: true,
      params: techLineParamsSchema,
      response: { 200: techTicketSchema, ...errs },
      detail: { tags, summary: "Remove a line (restocks consumed parts)" },
    },
  );

