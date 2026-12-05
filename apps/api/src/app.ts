/// <reference types="bun" />
import { cors } from "@elysiajs/cors";
import { fromTypes, openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { auth } from "./lib/auth";
import { allowedOrigins } from "./lib/env";
import { errorHandler } from "./lib/errors";
import { adminRoutes } from "./modules/admin/routes";
import { authRoutes } from "./modules/auth/routes";
import { staffRoutes } from "./modules/staff/routes";
import { storageRoutes } from "./modules/storage/routes";
import { counterCatalogRoutes } from "./modules/inventory/counter-routes";
import { inventoryRoutes } from "./modules/inventory/routes";
import { repairPublicRoutes } from "./modules/repair/public-routes";
import { repairRoutes } from "./modules/repair/routes";
import { salesRoutes } from "./modules/sales/routes";
import { shopRoutes } from "./modules/shop/routes";
import { taxonomyRoutes } from "./modules/taxonomy/routes";

export const app = new Elysia()
  .use(errorHandler)
  .use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      exposeHeaders: ["Retry-After"],
    }),
  )
  .use(
    openapi({
      path: "/openapi",
      references: fromTypes("src/app.ts"),
      documentation: {
        info: {
          title: "Baiki POS API",
          version: "0.0.1",
        },
      },
    }),
  )
  .use(authRoutes)
  .all("/api/auth/*", ({ request }) => auth.handler(request), {
    parse: "none",
    detail: { hide: true },
  })
  .get("/api/health", () => ({ status: "ok" as const }))
  .group("/api", (api) =>
    api
      .use(adminRoutes)
      .use(shopRoutes)
      .use(inventoryRoutes)
      .use(counterCatalogRoutes)
      .use(repairRoutes)
      .use(repairPublicRoutes)
      .use(salesRoutes)
      .use(staffRoutes)
      .use(storageRoutes)
      .use(taxonomyRoutes),
  );

export type App = typeof app;
