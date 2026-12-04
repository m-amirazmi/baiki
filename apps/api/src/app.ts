/// <reference types="bun" />
import { cors } from "@elysiajs/cors";
import { fromTypes, openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { auth } from "./lib/auth";
import { shopRoutes } from "./modules/shop/routes";

const allowedOrigins = [
  process.env.ADMIN_ORIGIN ?? "http://localhost:14100",
  process.env.COUNTER_ORIGIN ?? "http://localhost:14200",
  process.env.TRACKER_ORIGIN ?? "http://localhost:14300",
];

export const app = new Elysia()
  .use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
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
    detail: { hide: true },
  })
  .get("/api/health", () => ({ status: "ok" as const }))
  .group("/api", (api) => api.use(shopRoutes));

export type App = typeof app;
