import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  StatusBadge,
  useIsPhone,
  useT,
} from "@baiki/ui";
import { MessageCircleIcon } from "lucide-react";
import { formatIssueSummary, formatSen } from "@baiki/shared";
import { api } from "../lib/api";
import { unwrap } from "../lib/api-error";
import { formatDateTime } from "../lib/format";
import { useTechnicians } from "../lib/queries";
import { useSession } from "../lib/session-context";
import type { HandoffTarget } from "../lib/whatsapp";
import { RepairReprint } from "./repair-reprint";

interface RepairDetailDrawerProps {
  repairId: string | null;
  onClose: () => void;
  onHandoff: (target: HandoffTarget) => void;
}

export function RepairDetailDrawer({ repairId, onClose, onHandoff }: RepairDetailDrawerProps) {
  const { t, locale } = useT();
  const isPhone = useIsPhone();
  const { terminal } = useSession();
  const technicians = useTechnicians(terminal.outlet.id);
  const detail = useQuery({
    queryKey: ["repairs", "detail", repairId],
    queryFn: () => unwrap(api.repairs({ id: repairId ?? "" }).get()),
    enabled: repairId !== null,
  });
  const repair = detail.data;
  const tech = technicians.data?.find((item) => item.id === repair?.assignedTechId) ?? null;

  return (
    <Sheet open={repairId !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent side={isPhone ? "full" : "right"} className="w-full sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="font-mono">{repair?.ticketNumber ?? t("repairs.ticketFallback")}</SheetTitle>
          <SheetDescription>{repair ? repair.deviceLabel : t("repairs.loadingDetails")}</SheetDescription>
        </SheetHeader>
        {detail.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : detail.error ? (
          <p role="alert" className="text-sm text-destructive">
            {detail.error.message}
          </p>
        ) : repair ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={repair.status} />
              {repair.reworkOf ? (
                <Badge data-testid="drawer-rework-of" variant="outline">
                  {t("intake.reworkOf", { ticket: repair.reworkOf.ticketNumber })}
                </Badge>
              ) : null}
            </div>
            <dl className="grid gap-3 text-sm">
              {[
                [t("common.customer"), t("intake.customerWithPhone", { name: repair.customerName, phone: repair.customerPhone })],
                [t("common.imei"), repair.imeiOrSerial ?? "-"],
                [t("common.issue"), formatIssueSummary(repair.issues.map((i) => i.name), repair.reportedIssue)],
                [t("repairs.diagnosticNotes"), repair.diagnosticNotes ?? "-"],
                [t("common.estimate"), formatSen(repair.estimatedCostSen)],
                [t("common.deposit"), formatSen(repair.depositPaidSen)],
                [t("repairs.finalTotal"), formatSen(repair.finalTotalSen)],
                [t("common.created"), formatDateTime(repair.createdAt, locale)],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col gap-1 border-b pb-2">
                  <dt className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</dt>
                  <dd className="whitespace-pre-line break-words">{value}</dd>
                </div>
              ))}
            </dl>
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-bold uppercase tracking-wider">{t("repairs.statusLog")}</h3>
              <ul className="flex flex-col gap-1 text-sm">
                {repair.statusLogs.map((log) => (
                  <li key={log.id} className="flex justify-between gap-2">
                    <span>{t(`status.${log.toStatus}`)}</span>
                    <span className="font-mono text-xs text-muted-foreground">{formatDateTime(log.createdAt, locale)}</span>
                  </li>
                ))}
              </ul>
            </section>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                onHandoff({
                  techToken: repair.techToken,
                  ticketNumber: repair.ticketNumber,
                  deviceLabel: repair.deviceLabel,
                  techName: tech?.name ?? null,
                  techPhone: tech?.phone ?? null,
                })
              }
            >
              <MessageCircleIcon />
              {t("common.technicianHandoff")}
            </Button>
            <RepairReprint repair={repair} />
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
