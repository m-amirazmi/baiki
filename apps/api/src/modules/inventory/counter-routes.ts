import { Elysia } from "elysia";
import { z } from "zod/v4";
import { apiErrorSchema, counterCatalogSchema, serializedUnitSchema, serializedUnitsQuerySchema } from "@baiki/shared";
import { counterCookieConfig } from "../../lib/cookies";
import { guards } from "../../middleware/guards";
import { getCounterCatalog, listAvailableUnits } from "./counter-catalog.service";

const tags = ["Counter POS"];
const err = apiErrorSchema;

/** Counter-only reads for the POS: cost-free catalog mirror and available serialized units. */
export const counterCatalogRoutes = new Elysia({ name: "counter-catalog-routes", cookie: counterCookieConfig })
  .use(guards)
  .get("/counter/catalog", async ({ outletId }) => getCounterCatalog(outletId), {
    counterAuth: true,
    response: { 200: counterCatalogSchema, 401: err, 403: err },
    detail: { tags, summary: "POS catalog mirror for the terminal outlet (no cost price)" },
  })
  .get("/inventory/units", async ({ outletId, query }) => listAvailableUnits(outletId, query), {
    counterAuth: true,
    query: serializedUnitsQuerySchema,
    response: { 200: z.array(serializedUnitSchema), 400: err, 401: err, 403: err },
    detail: { tags, summary: "IN_STOCK serialized units at the terminal outlet (by itemId or exact IMEI)" },
  });
