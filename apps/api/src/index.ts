import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { shopRoutes } from "./modules/shop/routes";

const app = new Elysia()
  .use(
    cors({
      origin: [
        "http://localhost:14100", // counter
        "http://localhost:14200", // tracker
        "http://localhost:14300", // admin
      ],
      credentials: true,
    }),
  )
  .use(
    openapi({
      documentation: {
        info: {
          title: "Baiki POS API",
          version: "0.0.1",
        },
      },
    }),
  )
  .group("/api", (api) => api.use(shopRoutes))
  .listen(14000);

console.log(`Baiki API running at http://localhost:${app.server?.port}`);

export type App = typeof app;
