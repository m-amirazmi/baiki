import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";

const app = new Elysia()
  .use(
    cors({
      origin: [
        "http://localhost:5173", // counter
        "http://localhost:5174", // tracker
        "http://localhost:5175", // admin
      ],
      credentials: true,
    }),
  )
  .use(openapi())
  .get("/api/health", () => ({ status: "ok", service: "baiki-api" }))
  .listen(14000);

console.log(`Baiki API running at http://localhost:${app.server?.port}`);

export type App = typeof app;
