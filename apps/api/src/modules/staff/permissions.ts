import type { UpdateStaffInput, UserRole } from "@baiki/shared";
import { HttpError } from "../../lib/errors";
import type { AdminActor } from "../auth/admin-actor";

export interface StaffTarget {
  id: string;
  role: UserRole;
  outletId: string | null;
}

const isFloor = (role: UserRole) => role === "FRONTDESK" || role === "TECHNICIAN";
const forbidden = () => new HttpError(403, "FORBIDDEN", "You are not allowed to do this");
const notFound = () => new HttpError(404, "STAFF_NOT_FOUND", "Staff member not found");

/** Returns the outlet filter that must be applied to the list query. */
export function resolveListOutlet(actor: AdminActor, queryOutletId: string | undefined): string | undefined {
  if (actor.role === "OWNER") return queryOutletId;
  if (queryOutletId !== undefined && queryOutletId !== actor.outletId) throw forbidden();
  return actor.outletId ?? undefined;
}

export function assertCanCreate(actor: AdminActor, input: { role: UserRole; outletId: string | null }): void {
  if (actor.role === "OWNER") return;
  if (!isFloor(input.role) || input.outletId !== actor.outletId) throw forbidden();
}

/** Visibility for a manager: own outlet only; owners and other outlets look like 404. */
function assertVisibleToManager(actor: AdminActor, target: StaffTarget): void {
  if (target.role === "OWNER" || target.outletId !== actor.outletId) throw notFound();
}

export function assertCanEdit(actor: AdminActor, target: StaffTarget, patch: UpdateStaffInput): void {
  if (actor.role === "OWNER") return;
  assertVisibleToManager(actor, target);
  if (target.id === actor.userId) {
    // Managers may only touch their own profile fields and password.
    if (patch.role !== undefined || patch.status !== undefined || patch.outletId !== undefined) throw forbidden();
    return;
  }
  if (!isFloor(target.role)) throw forbidden();
  if (patch.outletId !== undefined || patch.password !== undefined) throw forbidden();
  if (patch.role !== undefined && !isFloor(patch.role)) throw forbidden();
}

export function assertCanSetPin(actor: AdminActor, target: StaffTarget): void {
  if (actor.role === "OWNER") return;
  assertVisibleToManager(actor, target);
  if (target.id === actor.userId) return;
  if (!isFloor(target.role)) throw forbidden();
}
