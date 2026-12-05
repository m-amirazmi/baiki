import { Elysia } from "elysia";
import { z } from "zod/v4";
import {
  apiErrorSchema,
  createCatalogItemSchema,
  adjustResultSchema,
  adminUnitsQuerySchema,
  serializedUnitSchema,
  adjustSchema,
  idParamsSchema,
  inventoryItemSchema,
  inventoryItemsQuerySchema,
  movementsPageSchema,
  movementsQuerySchema,
  stockInResultSchema,
  stockInSchema,
  stockMatrixQuerySchema,
  stockMatrixSchema,
  transferResultSchema,
  transferSchema,
  updateCatalogItemSchema,
} from "@baiki/shared";
import { counterCookieConfig } from "../../lib/cookies";
import { env } from "../../lib/env";
import { guards, resolveAdmin, resolveCounter } from "../../middleware/guards";
import { listOutletUnits } from "./counter-catalog.service";
import { createItem, listItems, updateItem } from "./service";
import { adjust, assertOutletScope, getStockMatrix, listMovements, stockIn, transfer } from "./stock.service";

const tags = ["Inventory"];
const err = apiErrorSchema;
const adminAuth = ["OWNER", "OUTLET_MANAGER"] as const;
const writeErrors = { 400: err, 401: err, 403: err, 404: err, 409: err } as const;
const adjustErrors = { ...writeErrors, 429: err } as const;

interface CookieJar {
  [name: string]: { value?: unknown } | undefined;
}

export const inventoryRoutes = new Elysia({ prefix: "/inventory", name: "inventory-routes", cookie: counterCookieConfig })
  .use(guards)
  .get(
    "/items",
    async ({ query, cookie, request }) => {
      // Admin origin -> admin session (sees inactive items and cost); otherwise any unlocked counter staff.
      const isAdmin = request.headers.get("origin") === env.ADMIN_ORIGIN;
      if (isAdmin) await resolveAdmin(request, true);
      else await resolveCounter(cookie as CookieJar, request, true);
      return listItems(query, { includeInactive: isAdmin, includeCost: isAdmin });
    },
    {
      query: inventoryItemsQuerySchema,
      response: { 200: z.array(inventoryItemSchema), 400: err, 401: err, 403: err },
      detail: { tags, summary: "List catalog items with per-outlet stock (search, barcode/SKU, type, outlet)" },
    },
  )
  .post("/items", async ({ body, status }) => status(201, await createItem(body)), {
    adminAuth,
    body: createCatalogItemSchema,
    response: { 201: inventoryItemSchema, ...writeErrors },
    detail: { tags, summary: "Create catalog item (initialises 0-stock rows when trackStock)" },
  })
  .patch("/items/:id", async ({ params, body, status }) => status(200, await updateItem(params.id, body)), {
    adminAuth,
    params: idParamsSchema,
    body: updateCatalogItemSchema,
    response: { 200: inventoryItemSchema, ...writeErrors },
    detail: { tags, summary: "Update catalog item" },
  })
  .get(
    "/stock",
    async ({ query, cookie, request }) => {
      if (request.headers.get("origin") === env.ADMIN_ORIGIN) await resolveAdmin(request, true);
      else await resolveCounter(cookie as CookieJar, request, true);
      return getStockMatrix(query);
    },
    {
      query: stockMatrixQuerySchema,
      response: { 200: stockMatrixSchema, 400: err, 401: err, 403: err },
      detail: { tags, summary: "Cross-branch stock matrix across all active outlets" },
    },
  )
  .post("/stock-in", async ({ body, actor, status }) => status(201, await stockIn(actor, body)), {
    adminAuth,
    body: stockInSchema,
    response: { 201: stockInResultSchema, ...writeErrors },
    detail: { tags, summary: "Add stock (and optional IMEIs) at an outlet" },
  })
  .post("/transfer", async ({ body, actor, status }) => status(201, await transfer(actor, body)), {
    adminAuth,
    body: transferSchema,
    response: { 201: transferResultSchema, ...writeErrors },
    detail: { tags, summary: "Atomic inter-branch stock transfer" },
  })
  .post("/adjust", async ({ body, actor, status }) => status(201, await adjust(actor, body)), {
    adminAuth,
    body: adjustSchema,
    response: { 201: adjustResultSchema, ...adjustErrors },
    detail: { tags, summary: "Manual stock adjustment (manager PIN + reason)" },
  })
  .get("/movements", async ({ query }) => listMovements(query), {
    adminAuth,
    query: movementsQuerySchema,
    response: { 200: movementsPageSchema, 400: err, 401: err, 403: err },
    detail: { tags, summary: "Stock movement ledger" },
  })
  .get(
    "/admin/units",
    async ({ query, actor }) => {
      assertOutletScope(actor, query.outletId);
      return listOutletUnits(query);
    },
    {
      adminAuth,
      query: adminUnitsQuerySchema,
      response: { 200: z.array(serializedUnitSchema), 400: err, 401: err, 403: err },
      detail: { tags, summary: "Serialized units of an item at one outlet (admin pickers)" },
    },
  );
