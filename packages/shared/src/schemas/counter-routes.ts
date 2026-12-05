import { z } from "zod/v4";
import { myPhoneSchema, uuidSchema } from "./common";

/** Counter `/` search params. `ticket`: a READY repair to put in the cart (Collect & pay). */
export const posRouteSearchSchema = z.object({ ticket: uuidSchema.optional().catch(undefined) });
export type PosRouteSearch = z.infer<typeof posRouteSearchSchema>;

export const RECORDS_TABS = ["sales", "repairs"] as const;
export type RecordsTab = (typeof RECORDS_TABS)[number];

/** Counter `/records` search params. */
export const recordsRouteSearchSchema = z.object({ tab: z.enum(RECORDS_TABS).optional().catch(undefined) });
export type RecordsRouteSearch = z.infer<typeof recordsRouteSearchSchema>;

/** Counter `/intake` search params. `phone`: digits from global search, seeded into a fresh intake draft once. */
export const intakeRouteSearchSchema = z.object({
  // The router's default parser reads `?phone=60123456789` as a number.
  phone: z
    .preprocess((value) => (typeof value === "number" ? String(value) : value), z.string().regex(/^\d+$/))
    .refine((value) => myPhoneSchema.safeParse(value).success)
    .optional()
    .catch(undefined),
});
export type IntakeRouteSearch = z.infer<typeof intakeRouteSearchSchema>;
