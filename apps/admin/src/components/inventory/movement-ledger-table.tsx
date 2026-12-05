import { Badge, EmptyState, InfoMeta, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, useT } from "@baiki/ui";
import type { StockMovementListItem } from "@baiki/shared";
import { formatDateTime } from "../../lib/format";
import { cn } from "@baiki/ui";

interface MovementLedgerTableProps {
  items: StockMovementListItem[] | undefined;
  loading: boolean;
}

export function MovementLedgerTable({ items, loading }: MovementLedgerTableProps) {
  const { t, locale } = useT();
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!items || items.length === 0) return <EmptyState>{t("inv.ledgerEmpty")}</EmptyState>;
  return (
    <div className="overflow-x-auto border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("inv.col.time")}</TableHead>
            <TableHead>{t("form.outlet")}</TableHead>
            <TableHead>{t("inv.item")}</TableHead>
            <TableHead>{t("inv.col.type")}</TableHead>
            <TableHead className="text-right">{t("inv.col.change")}</TableHead>
            <TableHead className="text-right">{t("inv.col.balance")}</TableHead>
            <TableHead>{t("form.reason")}</TableHead>
            <TableHead>{t("inv.col.by")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((m) => (
            <TableRow key={m.id}>
              <TableCell className="whitespace-nowrap text-sm">{formatDateTime(m.createdAt, locale)}</TableCell>
              <TableCell className="font-mono">{m.outletCode}</TableCell>
              <TableCell>
                {m.itemName}
                <span className="block font-mono text-xs text-muted-foreground">{m.itemSku}</span>
              </TableCell>
              <TableCell>
                <Badge variant="outline">{t(`movement.${m.movementType}`)}</Badge>
              </TableCell>
              <TableCell className={cn("text-right font-mono font-bold", m.quantityDelta < 0 && "text-destructive")}>
                {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
              </TableCell>
              <TableCell className="text-right font-mono">{m.balanceAfter}</TableCell>
              <TableCell className="max-w-56 truncate text-sm">{m.reason ?? "-"}</TableCell>
              <TableCell className="text-sm">
                {m.performedByName}
                {m.approvedByName ? (
                  <InfoMeta className="block text-xs text-muted-foreground" label="approved" value={m.approvedByName} />
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
