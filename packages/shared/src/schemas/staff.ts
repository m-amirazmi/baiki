import { z } from "zod/v4";
import { USER_ROLES, USER_STATUSES } from "../enums";
import { emailSchema, myPhoneSchema, passwordSchema, pinSchema, uuidSchema } from "./common";

/** Never exposes pinHash or password hashes. */
export const staffSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  email: z.string().nullable(),
  role: z.enum(USER_ROLES),
  outletId: uuidSchema.nullable(),
  phone: z.string().nullable(),
  status: z.enum(USER_STATUSES),
  hasPin: z.boolean(),
  hasPassword: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type StaffDto = z.infer<typeof staffSchema>;

export const staffListQuerySchema = z.object({
  outletId: uuidSchema.optional(),
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
});
export type StaffListQuery = z.infer<typeof staffListQuerySchema>;

const nameSchema = z.string().trim().min(1).max(100);

export const createStaffSchema = z
  .object({
    name: nameSchema,
    email: emailSchema.optional(),
    password: passwordSchema.optional(),
    role: z.enum(USER_ROLES),
    outletId: uuidSchema.nullable(),
    phone: myPhoneSchema.optional(),
    pin: pinSchema,
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (v.role === "OWNER") {
      if (v.outletId !== null) add("outletId", "Owners are not assigned to an outlet");
    } else if (v.outletId === null) {
      add("outletId", "outletId is required for non-owner staff");
    }
    if (v.role === "OWNER" || v.role === "OUTLET_MANAGER") {
      if (v.password === undefined) add("password", "password is required for owners and managers");
      if (v.email === undefined) add("email", "email is required for owners and managers");
    } else if (v.password !== undefined) {
      add("password", "Floor staff sign in with a PIN only");
    }
  });
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    role: z.enum(USER_ROLES),
    outletId: uuidSchema.nullable(),
    phone: myPhoneSchema.nullable(),
    status: z.enum(USER_STATUSES),
  })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), "At least one field is required");
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const setStaffPinSchema = z.object({ pin: pinSchema });
export type SetStaffPinInput = z.infer<typeof setStaffPinSchema>;
