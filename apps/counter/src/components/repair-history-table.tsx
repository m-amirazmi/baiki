import {
  EmptyState,
  Skeleton,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@baiki/ui";
import { formatSen, type RepairListItem } from "@baiki/shared";
import { formatDateTime } from "../lib/format";

interface RepairHistoryTableProps {
  items: RepairListItem[] | undefined;
  loading: boolean;
  onSelect: (item: RepairListItem) => void;
}

export function RepairHistoryTable({ items, loading, onSelect }: RepairHistoryTableProps) {
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!items || items.length === 0) return <EmptyState>No repair tickets match these filters.</EmptyState>;
  return (
    <div className="overflow-x-auto border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Ticket</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Device</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Estimate</TableHead>
            <TableHead>Created</TableHead>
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
              <TableCell className="font-mono font-semibold">{item.ticketNumber}</TableCell>
              <TableCell>
                {item.customerName}
                <span className="block font-mono text-xs text-muted-foreground">+{item.customerPhone}</span>
              </TableCell>
              <TableCell>{item.deviceLabel}</TableCell>
              <TableCell>
                <StatusBadge status={item.status} />
              </TableCell>
              <TableCell className="text-right font-mono">{formatSen(item.estimatedCostSen)}</TableCell>
              <TableCell className="whitespace-nowrap text-sm">{formatDateTime(item.createdAt)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
