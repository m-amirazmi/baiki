import type { RepairStatus, UserRole } from "./enums";

export const REPAIR_STATUS_TRANSITIONS: Record<RepairStatus, readonly RepairStatus[]> = {
  INTAKE: ["DIAGNOSING", "IN_REPAIR", "CANCELLED"],
  DIAGNOSING: ["WAITING_PARTS", "IN_REPAIR", "READY", "CANCELLED"],
  WAITING_PARTS: ["DIAGNOSING", "IN_REPAIR", "CANCELLED"],
  IN_REPAIR: ["WAITING_PARTS", "READY", "CANCELLED"],
  READY: ["IN_REPAIR", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export const TECH_SETTABLE_STATUSES: readonly RepairStatus[] = ["DIAGNOSING", "WAITING_PARTS", "IN_REPAIR", "READY"];
export const ITEM_EDITABLE_STATUSES: readonly RepairStatus[] = ["INTAKE", "DIAGNOSING", "WAITING_PARTS", "IN_REPAIR"];
export const CLOSED_STATUSES: readonly RepairStatus[] = ["COMPLETED", "CANCELLED"];
export const TECH_ROLES: readonly UserRole[] = ["OWNER", "OUTLET_MANAGER", "TECHNICIAN"];
export const COUNTER_CANCEL_ROLES: readonly UserRole[] = ["OWNER", "OUTLET_MANAGER", "FRONTDESK"];

export type RepairChannel = "TECH" | "COUNTER";

export function canTransition(from: RepairStatus, to: RepairStatus): boolean {
  return REPAIR_STATUS_TRANSITIONS[from].includes(to);
}

/** Transitions the given actor may perform from `from` (COMPLETED is only reachable via POS checkout). */
export function allowedTransitions(from: RepairStatus, channel: RepairChannel, role: UserRole): RepairStatus[] {
  const base = REPAIR_STATUS_TRANSITIONS[from];
  if (channel === "TECH") return base.filter((s) => TECH_SETTABLE_STATUSES.includes(s));
  return base.filter((s) => s !== "COMPLETED" && (s !== "CANCELLED" || COUNTER_CANCEL_ROLES.includes(role)));
}
