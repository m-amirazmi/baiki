import { Elysia } from "elysia";
import { z } from "zod/v4";
import { outletSchema } from "@baiki/shared";
import { listActiveOutlets } from "./service";

export const shopRoutes = new Elysia({ prefix: "/outlets" }).get("/", async () => listActiveOutlets(), {
  response: { 200: z.array(outletSchema) },
  detail: {
    tags: ["Shop"],
    summary: "List active outlets",
  },
});
