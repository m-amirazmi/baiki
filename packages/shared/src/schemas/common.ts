import { z } from "zod/v4";
import { FLOOR_EMAIL_DOMAIN } from "../enums";
import { SEN_MAX } from "../money";
import { normalizeMyPhone } from "../phone";

export const senSchema = z.number().int().min(0).max(SEN_MAX);
export const signedSenSchema = z.number().int().min(-SEN_MAX).max(SEN_MAX);
export const uuidSchema = z.uuid();
export const pinSchema = z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits");
/** Apply `.optional()` at use sites. */
export const clientMutationIdSchema = z.string().min(8).max(64);

export const myPhoneSchema = z
  .string()
  .transform((v) => normalizeMyPhone(v))
  .pipe(z.string().regex(/^60\d{8,10}$/, "Invalid Malaysian phone number"));

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const paginatedSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  });

/** Trims; empty string becomes null. */
export const nullableTrimmed = z
  .string()
  .transform((v) => {
    const t = v.trim();
    return t === "" ? null : t;
  })
  .nullable();

export const qtySchema = z.number().int().min(1);
export const signedQtySchema = z.number().int().refine((n) => n !== 0, "Quantity must not be 0");

export const isoDateTimeSchema = z.iso.datetime();

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email())
  .refine((v) => !v.endsWith(`@${FLOOR_EMAIL_DOMAIN}`), "This email domain is reserved");
export const passwordSchema = z.string().min(8).max(128);

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    retryAfterSeconds: z.number().optional(),
    remainingAttempts: z.number().optional(),
    available: z.number().int().optional(),
    totalSen: z.number().int().optional(),
    conflicts: z.array(z.string()).optional(),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const okSchema = z.object({ ok: z.literal(true) });
export const idParamsSchema = z.object({ id: uuidSchema });
