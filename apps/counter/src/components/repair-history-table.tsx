import {
  EmptyState,
  InfoBadge,
  Skeleton,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useT,
} from "@baiki/ui";
import { formatSen, type RepairListItem } from "@baiki/shared";
import { formatDateTime } from "../lib/format";

interface RepairHistoryTableProps {
  items: RepairListItem[] | undefined;
  loading: boolean;
  onSelect: (item: RepairListItem) => void;
  emptyText?: string;
}

export function RepairHistoryTable({ items, loading, onSelect, emptyText }: RepairHistoryTableProps) {
  const { t, locale } = useT();
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!items || items.length === 0) return <EmptyState>{emptyText ?? t("repairs.empty")}</EmptyState>;
  return (
    <div className="overflow-x-auto border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("common.ticket")}</TableHead>
            <TableHead>{t("common.customer")}</TableHead>
            <TableHead>{t("common.device")}</TableHead>
            <TableHead>{t("common.status")}</TableHead>
            <TableHead className="text-right">{t("common.estimate")}</TableHead>
            <TableHead>{t("common.created")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow
              key={item.id}
              tabIndex={0}
              className="min-h-(--control-h) cursor-pointer"
              onClick={() => onSelect(item)}
              onKeyDown={(event) => (event.key === "Enter" ? onSelect(item) : undefined)}
            >
              <TableCell className="font-mono font-semibold">
                {item.ticketNumber}
                {item.reworkOf ? (
                  <InfoBadge data-testid="list-rework-of" className="mt-1 flex" label="rework" value={item.reworkOf.ticketNumber} />
                ) : null}
              </TableCell>
              <TableCell>
                {item.customerName}
                <span className="block font-mono text-xs text-muted-foreground">+{item.customerPhone}</span>
              </TableCell>
              <TableCell>{item.deviceLabel}</TableCell>
              <TableCell>
                <StatusBadge status={item.status} />
              </TableCell>
              <TableCell className="text-right font-mono">{formatSen(item.estimatedCostSen)}</TableCell>
              <TableCell className="whitespace-nowrap text-sm">{formatDateTime(item.createdAt, locale)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
