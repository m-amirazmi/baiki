import { Elysia } from "elysia";
import { z } from "zod/v4";
import {
  apiErrorSchema,
  createOutletSchema,
  idParamsSchema,
  outletSchema,
  shopSettingsSchema,
  updateOutletSchema,
  updateShopSettingsSchema,
} from "@baiki/shared";
import { counterCookieConfig } from "../../lib/cookies";
import { env } from "../../lib/env";
import { guards, resolveAdmin, resolveCounter } from "../../middleware/guards";
import {
  createOutlet,
  getShopSettings,
  listActiveOutlets,
  listAllOutlets,
  updateOutlet,
  updateShopSettings,
} from "./service";

const err = apiErrorSchema;

interface CookieJar {
  [name: string]: { value?: unknown } | undefined;
}

export const shopRoutes = new Elysia({ name: "shop-routes", cookie: counterCookieConfig })
  .use(guards)
  .get("/outlets", async () => listActiveOutlets(), {
    response: { 200: z.array(outletSchema) },
    detail: { tags: ["Shop"], summary: "List active outlets" },
  })
  .get("/outlets/all", async () => listAllOutlets(), {
    adminAuth: ["OWNER"],
    response: { 200: z.array(outletSchema), 401: err, 403: err },
    detail: { tags: ["Shop"], summary: "List all outlets including inactive (owner)" },
  })
  .post("/outlets", async ({ body, status }) => status(201, await createOutlet(body)), {
    adminAuth: ["OWNER"],
    body: createOutletSchema,
    response: { 201: outletSchema, 400: err, 401: err, 403: err, 409: err },
    detail: { tags: ["Shop"], summary: "Create outlet (owner)" },
  })
  .patch("/outlets/:id", async ({ params, body, status }) => status(200, await updateOutlet(params.id, body)), {
    adminAuth: ["OWNER"],
    params: idParamsSchema,
    body: updateOutletSchema,
    response: { 200: outletSchema, 400: err, 401: err, 403: err, 404: err, 409: err },
    detail: { tags: ["Shop"], summary: "Update outlet (owner)" },
  })
  .get(
    "/shop/settings",
    async ({ cookie, request, status }) => {
      // Admin origin -> admin session (any admin role); otherwise any unlocked counter staff.
      if (request.headers.get("origin") === env.ADMIN_ORIGIN) await resolveAdmin(request, true);
      else await resolveCounter(cookie as CookieJar, request, true);
      return status(200, await getShopSettings());
    },
    {
      response: { 200: shopSettingsSchema, 401: err, 403: err, 404: err },
      detail: { tags: ["Shop"], summary: "Get shop settings" },
    },
  )
  .patch("/shop/settings", async ({ body, status }) => status(200, await updateShopSettings(body)), {
    adminAuth: ["OWNER"],
    body: updateShopSettingsSchema,
    response: { 200: shopSettingsSchema, 400: err, 401: err, 403: err, 404: err },
    detail: { tags: ["Shop"], summary: "Update shop settings (owner)" },
  });
