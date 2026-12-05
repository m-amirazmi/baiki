import { EmptyState, Skeleton, StatusBadge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, useT } from "@baiki/ui";
import { formatSen, type SaleListItem } from "@baiki/shared";
import { formatDateTime } from "../../lib/format";

interface SalesHistoryTableProps {
  items: SaleListItem[] | undefined;
  loading: boolean;
  onSelect: (item: SaleListItem) => void;
}

export function SalesHistoryTable({ items, loading, onSelect }: SalesHistoryTableProps) {
  const { t, locale } = useT();
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!items || items.length === 0) return <EmptyState>{t("sales.empty")}</EmptyState>;
  return (
    <div className="overflow-x-auto border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("sales.col.receipt")}</TableHead>
            <TableHead>{t("sales.col.time")}</TableHead>
            <TableHead>{t("sales.col.cashier")}</TableHead>
            <TableHead>{t("sales.col.payment")}</TableHead>
            <TableHead className="text-right">{t("sales.col.total")}</TableHead>
            <TableHead>{t("sales.col.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow
              key={item.id}
              tabIndex={0}
              data-testid="sale-row"
              className="min-h-(--control-h) cursor-pointer"
              onClick={() => onSelect(item)}
              onKeyDown={(event) => (event.key === "Enter" ? onSelect(item) : undefined)}
            >
              <TableCell className="font-mono font-semibold">{item.receiptNumber}</TableCell>
              <TableCell className="whitespace-nowrap text-sm">{formatDateTime(item.createdAt, locale)}</TableCell>
              <TableCell>{item.cashierName}</TableCell>
              <TableCell>{t(`payment.${item.paymentMethod}`)}</TableCell>
              <TableCell className="text-right font-mono">{formatSen(item.totalAmountSen)}</TableCell>
              <TableCell>
                <StatusBadge status={item.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
