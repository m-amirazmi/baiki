import { treaty } from "@elysiajs/eden";
import type { App } from "@baiki/api";

export function createApiClient(baseUrl: string) {
  return treaty<App>(baseUrl, {
    fetch: {
      credentials: "include",
    },
  });
}

export type ApiClient = ReturnType<typeof createApiClient>;
export type { App };
export type { Treaty } from "@elysiajs/eden";
