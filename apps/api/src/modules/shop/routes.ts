import { Elysia } from "elysia";
import { listActiveOutlets } from "./service";

export const shopRoutes = new Elysia({ prefix: "/outlets" }).get(
  "/",
  async () => {
    return listActiveOutlets();
  },
  {
    detail: {
      tags: ["Shop"],
      summary: "List active outlets",
    },
  },
);
