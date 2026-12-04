import type { RepairStatus, SaleStatus } from "@baiki/shared";
import { cn } from "../lib/utils";
import { Badge } from "./ui/badge";

export type AnyStatus = RepairStatus | SaleStatus;

const statusClass: Record<AnyStatus, string> = {
  INTAKE: "border-transparent bg-muted text-muted-foreground",
  DIAGNOSING: "border-ring text-foreground",
  WAITING_PARTS: "border-transparent bg-accent text-accent-foreground",
  IN_REPAIR: "border-transparent bg-primary text-primary-foreground",
  READY: "border-transparent bg-success text-success-foreground",
  COMPLETED: "border-success text-foreground",
  CANCELLED: "border-transparent bg-destructive text-destructive-foreground",
  VOIDED: "border-transparent bg-destructive text-destructive-foreground",
};

export interface StatusBadgeProps {
  status: AnyStatus;
  /** i18n override, e.g. `{ READY: t("status.ready") }`. Falls back to the enum value. */
  labels?: Partial<Record<AnyStatus, string>>;
  className?: string;
}

/** Semantic indicator for repair stages and sale statuses. */
export function StatusBadge({ status, labels, className }: StatusBadgeProps) {
  return (
    <Badge variant="outline" className={cn(statusClass[status], className)}>
      {labels?.[status] ?? status.replaceAll("_", " ")}
    </Badge>
  );
}
