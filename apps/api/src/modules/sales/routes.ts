import { Elysia } from "elysia";
import {
  apiErrorSchema,
  checkoutSchema,
  idParamsSchema,
  saleDetailSchema,
  salesListQuerySchema,
  salesPageSchema,
  voidSaleSchema,
  type UserRole,
} from "@baiki/shared";
import { counterCookieConfig } from "../../lib/cookies";
import { guards } from "../../middleware/guards";
import { checkout } from "./checkout.service";
import { getSaleDetail, listSales, type SalesActor } from "./query.service";
import { voidSale } from "./void.service";

const tags = ["Sales"];
const err = apiErrorSchema;
const readErrors = { 400: err, 401: err, 403: err, 404: err } as const;
const writeErrors = { ...readErrors, 409: err, 429: err } as const;

interface CounterCtx {
  outletId: string;
  staffId: string;
  staff: { role: UserRole };
}
const toActor = (c: CounterCtx): SalesActor => ({ staffId: c.staffId, role: c.staff.role, outletId: c.outletId });

export const salesRoutes = new Elysia({ name: "sales-routes", cookie: counterCookieConfig })
  .use(guards)
  .post(
    "/sales",
    async (ctx) => {
      const r = await checkout(toActor(ctx), ctx.body);
      // 201 for a new sale; 200 when an offline retry replays a known clientMutationId.
      return ctx.status(r.created ? 201 : 200, r.sale);
    },
    {
      counterAuth: true,
      body: checkoutSchema,
      response: { 200: saleDetailSchema, 201: saleDetailSchema, ...writeErrors },
      detail: {
        tags,
        summary: "POS checkout (idempotent via clientMutationId)",
        description:
          "Mixed cart of RETAIL, SERVICE and READY REPAIR_TICKET lines at the terminal outlet. A discount requires a manager PIN. CASH needs tendered >= total (change is returned); CARD, QR_DUITNOW, TRANSFER and SPLIT need tendered == total. SPLIT carries no per-method breakdown in V1.",
      },
    },
  )
  .get("/sales", async (ctx) => listSales(toActor(ctx), ctx.query), {
    counterAuth: true,
    query: salesListQuerySchema,
    response: { 200: salesPageSchema, ...readErrors },
    detail: { tags, summary: "Sales history (paginated; filter outlet/status/search/from/to, [from,to) on createdAt)" },
  })
  .get("/sales/:id", async (ctx) => getSaleDetail(ctx.params.id, toActor(ctx)), {
    counterAuth: true,
    params: idParamsSchema,
    response: { 200: saleDetailSchema, ...readErrors },
    detail: { tags, summary: "Sale detail (receipt reprint payload)" },
  })
  .post(
    "/sales/:id/void",
    async (ctx) => ctx.status(200, await voidSale(ctx.params.id, toActor(ctx), ctx.body)),
    {
      counterAuth: true,
      params: idParamsSchema,
      body: voidSaleSchema,
      response: { 200: saleDetailSchema, ...writeErrors },
      detail: { tags, summary: "Void a sale (manager PIN authorises; restocks and reopens repairs)" },
    },
  );
