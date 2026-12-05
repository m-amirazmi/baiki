import type { StaffDto, UserRole, UserStatus } from "@baiki/shared";
import type { api } from "../../lib/api";

export interface StaffForm {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  outletId: string;
  phone: string;
  status: UserStatus;
  pin: string;
}

export const emptyStaffForm = (outletId: string): StaffForm => ({
  name: "",
  email: "",
  password: "",
  role: "FRONTDESK",
  outletId,
  phone: "",
  status: "ACTIVE",
  pin: "",
});

export const formFromStaff = (s: StaffDto): StaffForm => ({
  name: s.name,
  email: s.email ?? "",
  password: "",
  role: s.role,
  outletId: s.outletId ?? "",
  phone: s.phone ?? "",
  status: s.status,
  pin: "",
});

export const needsLogin = (role: UserRole): boolean => role === "OWNER" || role === "OUTLET_MANAGER";

type CreateBody = Parameters<typeof api.staff.post>[0];
type UpdateBody = NonNullable<Parameters<ReturnType<typeof api.staff>["patch"]>[0]>;

export function toCreateBody(f: StaffForm): CreateBody {
  const login = needsLogin(f.role);
  return {
    name: f.name.trim(),
    role: f.role,
    outletId: f.role === "OWNER" ? null : f.outletId,
    phone: f.phone === "" ? undefined : f.phone,
    pin: f.pin,
    email: login ? f.email.trim() : undefined,
    password: login ? f.password : undefined,
  };
}

/** Only changed fields: the API rejects some fields (role, status) on self-edits even when unchanged. */
export function toUpdateBody(f: StaffForm, original: StaffDto): UpdateBody {
  const body: UpdateBody = {};
  if (f.name.trim() !== original.name) body.name = f.name.trim();
  if (f.role !== original.role) body.role = f.role;
  if (f.status !== original.status) body.status = f.status;
  const outlet = f.role === "OWNER" ? null : f.outletId;
  if (outlet !== original.outletId) body.outletId = outlet;
  if ((f.phone === "" ? null : f.phone) !== original.phone) body.phone = f.phone === "" ? null : f.phone;
  if (needsLogin(f.role) && f.email.trim() !== (original.email ?? "")) body.email = f.email.trim();
  if (needsLogin(f.role) && f.password !== "") body.password = f.password;
  return body;
}

export function isStaffFormValid(f: StaffForm, editing: boolean): boolean {
  if (f.name.trim() === "") return false;
  if (f.role !== "OWNER" && f.outletId === "") return false;
  if (f.phone !== "" && !/^60\d{8,10}$/.test(f.phone)) return false;
  if (editing) return f.pin === "" || /^\d{4}$/.test(f.pin);
  if (!/^\d{4}$/.test(f.pin)) return false;
  return !needsLogin(f.role) || (f.email.trim() !== "" && f.password.length >= 8);
}
