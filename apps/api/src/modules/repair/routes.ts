import { Elysia } from "elysia";
import { z } from "zod/v4";
import {
  addAttachmentSchema,
  addRepairItemSchema,
  apiErrorSchema,
  counterTechnicianSchema,
  createRepairSchema,
  repairStatsSchema,
  customerLookupQuerySchema,
  customerLookupResultSchema,
  idParamsSchema,
  repairDetailSchema,
  repairLineParamsSchema,
  repairListQuerySchema,
  repairsPageSchema,
  repairStatusUpdateSchema,
  type UserRole,
} from "@baiki/shared";
import { repairStatsForOutlet } from "./stats.service";
import { counterCookieConfig } from "../../lib/cookies";
import { guards } from "../../middleware/guards";
import { addAttachment, addItem, removeItem, updateStatus, type WorkbenchActor } from "./workbench.service";
import { createRepair, getRepairDetail, listOutletTechnicians, listRepairs, lookupCustomer, type RepairActor } from "./service";

const tags = ["Repair"];
const err = apiErrorSchema;
const readErrors = { 400: err, 401: err, 403: err, 404: err } as const;

interface CounterCtx {
  outletId: string;
  staffId: string;
  staff: { role: UserRole };
}
const toWorkbenchActor = (c: CounterCtx): WorkbenchActor => ({
  staffId: c.staffId,
  role: c.staff.role,
  channel: "COUNTER",
  outletScope: c.staff.role === "OWNER" ? null : c.outletId,
});
const mutationErrors = { ...readErrors, 409: err } as const;
const toActor = (c: CounterCtx): RepairActor => ({ staffId: c.staffId, role: c.staff.role, outletId: c.outletId });

export const repairRoutes = new Elysia({ name: "repair-routes", cookie: counterCookieConfig })
  .use(guards)
  .get("/customers/lookup", ({ query }) => lookupCustomer(query.phone), {
    counterAuth: true,
    query: customerLookupQuerySchema,
    response: { 200: customerLookupResultSchema, 400: err, 401: err, 403: err },
    detail: { tags, summary: "Customer by phone with known devices, open tickets, history and stats (all outlets)" },
  })
  .get("/counter/repair-stats", async ({ outletId }) => repairStatsForOutlet(outletId), {
    counterAuth: true,
    response: { 200: repairStatsSchema, 401: err, 403: err },
    detail: { tags, summary: "Repair counts of the terminal outlet per category, brand and model (intake tiles)" },
  })
  .get("/counter/technicians", async ({ outletId }) => listOutletTechnicians(outletId), {
    counterAuth: true,
    response: { 200: z.array(counterTechnicianSchema), 401: err, 403: err },
    detail: { tags, summary: "Active technicians of the terminal outlet (intake picker, WhatsApp handoff)" },
  })
  .post(
    "/repairs",
    async (ctx) => {
      const r = await createRepair(toActor(ctx), ctx.body);
      // 201 for a new ticket; 200 when an offline retry replays a known clientMutationId.
      return ctx.status(r.created ? 201 : 200, r.repair);
    },
    {
      counterAuth: true,
      body: createRepairSchema,
      response: { 200: repairDetailSchema, 201: repairDetailSchema, 400: err, 401: err, 403: err, 409: err },
      detail: { tags, summary: "Repair intake (idempotent via clientMutationId; optional client trackingToken, 409 TRACKING_TOKEN_CONFLICT on collision)" },
    },
  )
  .get("/repairs", async (ctx) => listRepairs(toActor(ctx), ctx.query), {
    counterAuth: true,
    query: repairListQuerySchema,
    response: { 200: repairsPageSchema, 400: err, 401: err, 403: err },
    detail: { tags, summary: "Repair history (paginated; filter outlet/status/search)" },
  })
  .get("/repairs/:id", async (ctx) => getRepairDetail(ctx.params.id, toActor(ctx)), {
    counterAuth: true,
    params: idParamsSchema,
    response: { 200: repairDetailSchema, ...readErrors },
    detail: { tags, summary: "Repair ticket detail" },
  })
  .patch(
    "/repairs/:id/status",
    async (ctx) => {
      await updateStatus(ctx.params.id, toWorkbenchActor(ctx), ctx.body);
      return ctx.status(200, await getRepairDetail(ctx.params.id, toActor(ctx)));
    },
    {
      counterAuth: true,
      params: idParamsSchema,
      body: repairStatusUpdateSchema,
      response: { 200: repairDetailSchema, ...mutationErrors },
      detail: {
        tags,
        summary: "Change repair status / diagnostic notes",
        description: "Unused parts must be removed (which restocks them) before cancelling; cancelling does not touch stock.",
      },
    },
  )
  .post(
    "/repairs/:id/attachments",
    async (ctx) => {
      await addAttachment(ctx.params.id, toWorkbenchActor(ctx), ctx.body);
      return ctx.status(201, await getRepairDetail(ctx.params.id, toActor(ctx)));
    },
    {
      counterAuth: true,
      params: idParamsSchema,
      body: addAttachmentSchema,
      response: { 201: repairDetailSchema, ...mutationErrors },
      detail: { tags, summary: "Attach a photo (any stage)" },
    },
  )
  .post(
    "/repairs/:id/items",
    async (ctx) => {
      await addItem(ctx.params.id, toWorkbenchActor(ctx), ctx.body);
      return ctx.status(201, await getRepairDetail(ctx.params.id, toActor(ctx)));
    },
    {
      counterAuth: true,
      params: idParamsSchema,
      body: addRepairItemSchema,
      response: { 201: repairDetailSchema, ...mutationErrors },
      detail: { tags, summary: "Add a PART (consumes stock) or SERVICE line" },
    },
  )
  .delete(
    "/repairs/:id/items/:lineId",
    async (ctx) => {
      await removeItem(ctx.params.id, toWorkbenchActor(ctx), ctx.params.lineId);
      return ctx.status(200, await getRepairDetail(ctx.params.id, toActor(ctx)));
    },
    {
      counterAuth: true,
      params: repairLineParamsSchema,
      response: { 200: repairDetailSchema, ...mutationErrors },
      detail: {
        tags,
        summary: "Remove a line (restocks consumed parts)",
        description: "Unused parts must be removed (which restocks them) before cancelling the ticket.",
      },
    },
  );
