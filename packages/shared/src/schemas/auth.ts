import { z } from "zod/v4";
import { USER_ROLES, USER_STATUSES } from "../enums";
import { myPhoneSchema, pinSchema, uuidSchema } from "./common";

export const terminalBindSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
  outletId: uuidSchema,
});
export type TerminalBindInput = z.infer<typeof terminalBindSchema>;

export const pinUnlockSchema = z.object({ pin: pinSchema });
export type PinUnlockInput = z.infer<typeof pinUnlockSchema>;

/** Never exposes pinHash. */
export const staffSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  email: z.string(),
  role: z.enum(USER_ROLES),
  outletId: uuidSchema.nullable(),
  phone: z.string().nullable(),
  status: z.enum(USER_STATUSES),
  createdAt: z.iso.datetime(),
});
export type StaffDto = z.infer<typeof staffSchema>;

export const createStaffSchema = z
  .object({
    name: z.string().trim().min(1),
    email: z.email(),
    role: z.enum(USER_ROLES),
    outletId: uuidSchema.nullable(),
    phone: myPhoneSchema.optional(),
    pin: pinSchema,
  })
  .refine((v) => v.role === "owner" || v.outletId !== null, {
    path: ["outletId"],
    message: "outletId is required for non-owner staff",
  });
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = z.object({
  name: z.string().trim().min(1).optional(),
  role: z.enum(USER_ROLES).optional(),
  outletId: uuidSchema.nullable().optional(),
  phone: myPhoneSchema.nullable().optional(),
  status: z.enum(USER_STATUSES).optional(),
});
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const setStaffPinSchema = z.object({ pin: pinSchema });
export type SetStaffPinInput = z.infer<typeof setStaffPinSchema>;
