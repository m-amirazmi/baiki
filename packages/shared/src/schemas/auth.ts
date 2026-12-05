import { z } from "zod/v4";
import { USER_ROLES } from "../enums";
import { emailSchema, pinSchema, uuidSchema } from "./common";

export const terminalBindSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  outletId: uuidSchema,
});
export type TerminalBindInput = z.infer<typeof terminalBindSchema>;

export const pinUnlockSchema = z.object({ pin: pinSchema });
export type PinUnlockInput = z.infer<typeof pinUnlockSchema>;

export const terminalStateSchema = z.object({
  terminalId: uuidSchema,
  outlet: z.object({ id: uuidSchema, code: z.string(), name: z.string() }),
  boundAt: z.iso.datetime(),
});
export type TerminalStateDto = z.infer<typeof terminalStateSchema>;

export const counterStaffSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  role: z.enum(USER_ROLES),
  outletId: uuidSchema.nullable(),
});
export type CounterStaffDto = z.infer<typeof counterStaffSchema>;

export const terminalBindResponseSchema = z.object({ terminal: terminalStateSchema });
export type TerminalBindResponse = z.infer<typeof terminalBindResponseSchema>;

export const pinUnlockResponseSchema = z.object({
  terminal: terminalStateSchema,
  staff: counterStaffSchema,
  expiresAt: z.iso.datetime(),
});
export type PinUnlockResponse = z.infer<typeof pinUnlockResponseSchema>;

export const authMeSchema = z.object({
  terminal: terminalStateSchema.nullable(),
  staff: counterStaffSchema.nullable(),
  staffExpiresAt: z.iso.datetime().nullable(),
  /** Set while the counter is locked by a person: only they can unlock it. Null after "switch staff". */
  lockedStaff: counterStaffSchema.nullable().default(null),
});
export type AuthMeDto = z.infer<typeof authMeSchema>;

export const managerPinVerifySchema = z.object({ pin: pinSchema });
export type ManagerPinVerifyInput = z.infer<typeof managerPinVerifySchema>;

export const managerApprovalSchema = z.object({
  approverId: uuidSchema,
  approverName: z.string(),
  role: z.enum(USER_ROLES),
});
export type ManagerApproval = z.infer<typeof managerApprovalSchema>;

/** Signed-in backoffice user (Better Auth session). Floor roles never reach this shape. */
export const adminMeSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  email: z.string(),
  role: z.enum(["OWNER", "OUTLET_MANAGER"]),
  outletId: uuidSchema.nullable(),
  outlet: z.object({ id: uuidSchema, code: z.string(), name: z.string() }).nullable(),
});
export type AdminMeDto = z.infer<typeof adminMeSchema>;
