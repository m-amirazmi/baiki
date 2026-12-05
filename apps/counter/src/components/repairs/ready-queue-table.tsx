import { Button, EmptyState, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, useT } from "@baiki/ui";
import { formatSen } from "@baiki/shared";
import type { ReadyRepairRow } from "../../lib/db";
import { ticketDueSen } from "../../lib/pos-cart";

interface ReadyQueueTableProps {
  rows: ReadyRepairRow[] | undefined;
  loading: boolean;
  onSelect: (row: ReadyRepairRow) => void;
  onCollect: (row: ReadyRepairRow) => void;
}

/** READY tickets of this branch (cached on the device, so it works offline) with Collect & pay. */
export function ReadyQueueTable({ rows, loading, onSelect, onCollect }: ReadyQueueTableProps) {
  const { t } = useT();
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!rows || rows.length === 0) return <EmptyState>{t("repairQueue.noReady")}</EmptyState>;
  return (
    <div data-testid="ready-queue" className="overflow-x-auto border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("common.ticket")}</TableHead>
            <TableHead>{t("common.customer")}</TableHead>
            <TableHead className="max-md:hidden">{t("common.device")}</TableHead>
            <TableHead className="text-right">{t("repairQueue.due")}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.id}
              tabIndex={0}
              className="cursor-pointer"
              onClick={() => onSelect(row)}
              onKeyDown={(event) => (event.key === "Enter" && event.target === event.currentTarget ? onSelect(row) : undefined)}
            >
              <TableCell className="whitespace-nowrap font-mono font-semibold">{row.ticketNumber}</TableCell>
              <TableCell>
                {row.customerName}
                <span className="block font-mono text-xs text-muted-foreground">+{row.customerPhone}</span>
              </TableCell>
              <TableCell className="max-md:hidden">{row.deviceLabel}</TableCell>
              <TableCell className="text-right font-mono">{formatSen(ticketDueSen(row))}</TableCell>
              <TableCell className="text-right">
                <Button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onCollect(row);
                  }}
                >
                  {t("search.collectPay")}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
