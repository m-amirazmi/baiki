import { z } from "zod/v4";
import { uuidSchema } from "./common";

/** Counter `/` search params. `ticket`: a READY repair to put in the cart (Collect & pay). */
export const posRouteSearchSchema = z.object({ ticket: uuidSchema.optional().catch(undefined) });
export type PosRouteSearch = z.infer<typeof posRouteSearchSchema>;

export const RECORDS_TABS = ["sales", "repairs"] as const;
export type RecordsTab = (typeof RECORDS_TABS)[number];

/** Counter `/records` search params. */
export const recordsRouteSearchSchema = z.object({ tab: z.enum(RECORDS_TABS).optional().catch(undefined) });
export type RecordsRouteSearch = z.infer<typeof recordsRouteSearchSchema>;
