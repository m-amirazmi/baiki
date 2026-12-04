/// <reference types="bun" />
import { cors } from "@elysiajs/cors";
import { fromTypes, openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { auth } from "./lib/auth";
import { allowedOrigins } from "./lib/env";
import { shopRoutes } from "./modules/shop/routes";

export const app = new Elysia()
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
  .all("/api/auth/*", ({ request }) => auth.handler(request), {
    parse: "none",
    detail: { hide: true },
  })
  .get("/api/health", () => ({ status: "ok" as const }))
  .group("/api", (api) => api.use(shopRoutes));

export type App = typeof app;
