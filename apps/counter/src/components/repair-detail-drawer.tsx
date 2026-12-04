import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  StatusBadge,
  useIsPhone,
} from "@baiki/ui";
import { MessageCircleIcon } from "lucide-react";
import { formatSen } from "@baiki/shared";
import { api } from "../lib/api";
import { unwrap } from "../lib/api-error";
import { formatDateTime } from "../lib/format";
import { useTechnicians } from "../lib/queries";
import { useSession } from "../lib/session-context";
import type { HandoffTarget } from "../lib/whatsapp";

interface RepairDetailDrawerProps {
  repairId: string | null;
  onClose: () => void;
  onHandoff: (target: HandoffTarget) => void;
}

export function RepairDetailDrawer({ repairId, onClose, onHandoff }: RepairDetailDrawerProps) {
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
          <SheetTitle className="font-mono">{repair?.ticketNumber ?? "Repair ticket"}</SheetTitle>
          <SheetDescription>{repair ? repair.deviceLabel : "Loading ticket details"}</SheetDescription>
        </SheetHeader>
        {detail.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : detail.error ? (
          <p role="alert" className="text-sm text-destructive">
            {detail.error.message}
          </p>
        ) : repair ? (
          <div className="flex flex-col gap-4">
            <StatusBadge status={repair.status} className="self-start" />
            <dl className="grid gap-3 text-sm">
              {[
                ["Customer", `${repair.customerName} (+${repair.customerPhone})`],
                ["IMEI / serial", repair.imeiOrSerial ?? "-"],
                ["Issue", repair.reportedIssue],
                ["Diagnostic notes", repair.diagnosticNotes ?? "-"],
                ["Estimate", formatSen(repair.estimatedCostSen)],
                ["Deposit", formatSen(repair.depositPaidSen)],
                ["Final total", formatSen(repair.finalTotalSen)],
                ["Created", formatDateTime(repair.createdAt)],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col gap-1 border-b pb-2">
                  <dt className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</dt>
                  <dd className="whitespace-pre-line break-words">{value}</dd>
                </div>
              ))}
            </dl>
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-bold uppercase tracking-wider">Status log</h3>
              <ul className="flex flex-col gap-1 text-sm">
                {repair.statusLogs.map((log) => (
                  <li key={log.id} className="flex justify-between gap-2">
                    <span>{log.toStatus.replaceAll("_", " ")}</span>
                    <span className="font-mono text-xs text-muted-foreground">{formatDateTime(log.createdAt)}</span>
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
              Technician handoff
            </Button>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
