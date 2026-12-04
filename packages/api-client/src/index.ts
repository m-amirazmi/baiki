import { treaty } from "@elysiajs/eden";
import type { App } from "@baiki/api";

export function createApiClient(baseUrl: string) {
  return treaty<App>(baseUrl, {
    // Keep ISO timestamps as strings at runtime so values match the inferred types and
    // the zod/v4 contracts (`z.iso.datetime()`); Eden would otherwise coerce them to `Date`.
    parseDate: false,
    fetch: {
      credentials: "include",
    },
  });
}

export type ApiClient = ReturnType<typeof createApiClient>;
export type { App };
export type { Treaty } from "@elysiajs/eden";
