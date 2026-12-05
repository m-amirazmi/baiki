import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Button, EmptyState, ThermalReceipt80mm, useT, type ReceiptShopInfo } from "@baiki/ui";
import { MessageCircleIcon, PlusIcon, PrinterIcon } from "lucide-react";
import { counterDb } from "../../lib/db";
import { trackerUrl } from "../../lib/format";
import { OutboxStateChip } from "../outbox-state-chip";
import type { HandoffTarget } from "../../lib/whatsapp";
import { WhatsappHandoffModal } from "../whatsapp-handoff-modal";

interface IntakeReceiptViewProps {
  clientMutationId: string;
  shop: ReceiptShopInfo;
  onNewIntake: () => void;
}

/** Prints from the local outbox row, so it works offline. Server numbers/tokens appear once synced. */
export function IntakeReceiptView({ clientMutationId, shop, onNewIntake }: IntakeReceiptViewProps) {
  const { t } = useT();
  const row = useLiveQuery(() => counterDb.outbox.get(clientMutationId), [clientMutationId]);
  const entry = row?.kind === "REPAIR_INTAKE" ? row : undefined;
  const [handoff, setHandoff] = useState<HandoffTarget | null>(null);
  if (!entry) return <EmptyState>{t("intake.loadingReceipt")}</EmptyState>;

  const { receipt, result } = entry;
  const synced = entry.status === "SYNCED" && result !== null;
  const trackingUrl = trackerUrl("r", result?.trackingToken ?? entry.payload.trackingToken);

  return (
    <div className="flex w-full flex-col gap-6 p-4 md:p-6">
      <header className="afix-accent-bar flex flex-wrap items-start justify-between gap-4 border bg-card p-5">
        <div className="flex flex-col gap-3">
          <h1 className="text-2xl font-extrabold uppercase tracking-tight">{t("intake.ticketCreated")}</h1>
          <OutboxStateChip entry={entry} />
          <p data-testid="intake-assignee" className="text-sm font-bold">
            {receipt.techName ? t("intake.assignedTo", { name: receipt.techName }) : t("intake.unassigned")}
          </p>
          {!synced ? <p className="text-sm text-muted-foreground">{t("intake.savedOnDevice")}</p> : null}
          {entry.reprintRequired ? (
            <p data-testid="reprint-required" className="border border-primary p-3 text-sm font-bold print:hidden">
              {t("intake.reprintRequired")}
            </p>
          ) : null}
        </div>
      </header>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <Button type="button" onClick={() => window.print()}>
          <PrinterIcon />
          {t("intake.print")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!synced}
          onClick={() =>
            result &&
            setHandoff({
              techToken: result.techToken,
              ticketNumber: result.ticketNumber,
              deviceLabel: receipt.deviceLabel,
              techName: receipt.techName,
              techPhone: receipt.techPhone,
            })
          }
        >
          <MessageCircleIcon />
          {t("common.technicianHandoff")}
        </Button>
        <Button type="button" variant="outline" onClick={onNewIntake}>
          <PlusIcon />
          {t("intake.newIntake")}
        </Button>
      </div>
      {!synced ? (
        <p className="text-center text-sm text-muted-foreground print:hidden">{t("intake.handoffAfterSync")}</p>
      ) : null}
      <div className="overflow-x-auto">
        <ThermalReceipt80mm
          className="mx-auto"
          shop={shop}
          outletName={receipt.outletName}
          createdAt={new Date(entry.createdAt)}
          pendingSync={!synced}
          data={{
            kind: "REPAIR_INTAKE",
            ticketNumber: result?.ticketNumber ?? entry.provisionalNumber,
            customerName: receipt.customerName,
            customerPhone: receipt.customerPhone,
            deviceLabel: receipt.deviceLabel,
            imeiOrSerial: receipt.imeiOrSerial,
            reportedIssue: receipt.reportedIssue,
            issueNames: receipt.issueNames ?? [],
            estimatedCostSen: receipt.estimatedCostSen,
            depositPaidSen: receipt.depositPaidSen,
            trackingUrl,
            tncSnapshot: receipt.tncSnapshot,
            signatureDataUrl: entry.payload.customerSignature,
            reworkOfTicketNumber: receipt.reworkOfTicketNumber ?? null,
          }}
        />
      </div>
      <WhatsappHandoffModal target={handoff} onOpenChange={(open) => (open ? undefined : setHandoff(null))} />
    </div>
  );
}
