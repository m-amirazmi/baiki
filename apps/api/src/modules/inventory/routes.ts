import { Elysia } from "elysia";
import { z } from "zod/v4";
import {
  apiErrorSchema,
  createCatalogItemSchema,
  idParamsSchema,
  inventoryItemSchema,
  inventoryItemsQuerySchema,
  updateCatalogItemSchema,
} from "@baiki/shared";
import { counterCookieConfig } from "../../lib/cookies";
import { env } from "../../lib/env";
import { guards, resolveAdmin, resolveCounter } from "../../middleware/guards";
import { createItem, listItems, updateItem } from "./service";

const tags = ["Inventory"];
const err = apiErrorSchema;
const adminAuth = ["OWNER", "OUTLET_MANAGER"] as const;
const writeErrors = { 400: err, 401: err, 403: err, 404: err, 409: err } as const;

interface CookieJar {
  [name: string]: { value?: unknown } | undefined;
}

export const inventoryRoutes = new Elysia({ prefix: "/inventory", name: "inventory-routes", cookie: counterCookieConfig })
  .use(guards)
  .get(
    "/items",
    async ({ query, cookie, request }) => {
      // Admin origin -> admin session (sees inactive items); otherwise any unlocked counter staff.
      const isAdmin = request.headers.get("origin") === env.ADMIN_ORIGIN;
      if (isAdmin) await resolveAdmin(request, true);
      else await resolveCounter(cookie as CookieJar, request, true);
      return listItems(query, { includeInactive: isAdmin });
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
  });
