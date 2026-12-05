import { Badge, EmptyState, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, useT } from "@baiki/ui";
import type { StockMatrix } from "@baiki/shared";
import { cn } from "@baiki/ui";

interface StockMatrixTableProps {
  matrix: StockMatrix | undefined;
  loading: boolean;
}

/** Cross-branch quantities. A level at or below the item's threshold is flagged. */
export function StockMatrixTable({ matrix, loading }: StockMatrixTableProps) {
  const { t } = useT();
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!matrix || matrix.rows.length === 0) return <EmptyState>{t("inv.matrixEmpty")}</EmptyState>;
  return (
    <div className="overflow-x-auto border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("inv.item")}</TableHead>
            {matrix.outlets.map((outlet) => (
              <TableHead key={outlet.id} className="text-right font-mono" title={outlet.name}>
                {outlet.code}
              </TableHead>
            ))}
            <TableHead className="text-right">{t("inv.total")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {matrix.rows.map((row) => (
            <TableRow key={row.itemId}>
              <TableCell>
                <span className="font-semibold">{row.name}</span>
                <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  {row.sku}
                  <Badge variant="outline">{t(`itemType.${row.itemType}`)}</Badge>
                  {row.isSerialized ? <Badge variant="muted">{t("inv.serialized")}</Badge> : null}
                </span>
              </TableCell>
              {matrix.outlets.map((outlet) => {
                const quantity = row.levels.find((level) => level.outletId === outlet.id)?.quantity ?? 0;
                return (
                  <TableCell
                    key={outlet.id}
                    className={cn("text-right font-mono", quantity <= row.lowStockThreshold && "font-bold text-destructive")}
                  >
                    {quantity}
                  </TableCell>
                );
              })}
              <TableCell className="text-right font-mono font-bold">{row.total}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
