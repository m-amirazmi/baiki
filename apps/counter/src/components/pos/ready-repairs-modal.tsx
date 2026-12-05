import { EmptyState, SelectableTile, useT } from "@baiki/ui";
import { WrenchIcon } from "lucide-react";
import { formatSen } from "@baiki/shared";
import type { ReadyRepairRow } from "../../lib/db";
import { ticketDueSen } from "../../lib/pos-cart";
import { ResponsiveModal } from "../responsive-modal";

interface ReadyRepairsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rows: ReadyRepairRow[];
  /** Tickets already in the cart or in an unsynced sale on this device. */
  excludeIds: ReadonlySet<string>;
  truncated: boolean;
  onPick: (row: ReadyRepairRow) => void;
}

export function ReadyRepairsModal({ open, onOpenChange, rows, excludeIds, truncated, onPick }: ReadyRepairsModalProps) {
  const { t } = useT();
  const visible = rows.filter((row) => !excludeIds.has(row.id));
  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={t("pos.readyRepairs")} description={t("pos.readyRepairsDescription")}>
      {visible.length === 0 ? (
        <EmptyState>{t("pos.noReadyRepairs")}</EmptyState>
      ) : (
        <div className="flex max-h-[60dvh] flex-col gap-2 overflow-y-auto" data-testid="ready-repairs">
          {visible.map((row) => (
            <SelectableTile
              key={row.id}
              icon={<WrenchIcon />}
              title={<span className="font-mono">{row.ticketNumber}</span>}
              subtitle={`${row.customerName} · ${row.deviceLabel} · ${t("pos.amountDue", { amount: formatSen(ticketDueSen(row)) })}`}
              onClick={() => {
                onPick(row);
                onOpenChange(false);
              }}
            />
          ))}
        </div>
      )}
      {truncated ? <p className="text-sm text-muted-foreground">{t("pos.readyRepairsTruncated")}</p> : null}
    </ResponsiveModal>
  );
}
