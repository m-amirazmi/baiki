import { Elysia } from "elysia";
import {
  apiErrorSchema,
  createRepairSchema,
  customerLookupQuerySchema,
  customerLookupResultSchema,
  idParamsSchema,
  repairDetailSchema,
  repairListQuerySchema,
  repairsPageSchema,
} from "@baiki/shared";
import { counterCookieConfig } from "../../lib/cookies";
import { guards } from "../../middleware/guards";
import { createRepair, getRepairDetail, listRepairs, lookupCustomer, type RepairActor } from "./service";

const tags = ["Repair"];
const err = apiErrorSchema;
const readErrors = { 400: err, 401: err, 403: err, 404: err } as const;

interface CounterCtx {
  outletId: string;
  staffId: string;
  staff: { role: string };
}
const toActor = (c: CounterCtx): RepairActor => ({ staffId: c.staffId, role: c.staff.role, outletId: c.outletId });

export const repairRoutes = new Elysia({ name: "repair-routes", cookie: counterCookieConfig })
  .use(guards)
  .get("/customers/lookup", async ({ query }) => ({ customer: await lookupCustomer(query.phone) }), {
    counterAuth: true,
    query: customerLookupQuerySchema,
    response: { 200: customerLookupResultSchema, 400: err, 401: err, 403: err },
    detail: { tags, summary: "Look up a repeat customer by phone (autofill)" },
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
      detail: { tags, summary: "Repair intake (idempotent via clientMutationId)" },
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
  });
