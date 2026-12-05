import { Badge, EmptyState, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, useT } from "@baiki/ui";
import { formatSen, type InventoryItemDto } from "@baiki/shared";
import { assetUrl } from "../../lib/format";

interface CatalogItemTableProps {
  items: InventoryItemDto[] | undefined;
  loading: boolean;
  onSelect: (item: InventoryItemDto) => void;
}

export function CatalogItemTable({ items, loading, onSelect }: CatalogItemTableProps) {
  const { t } = useT();
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!items || items.length === 0) return <EmptyState>{t("catalog.empty")}</EmptyState>;
  return (
    <div className="overflow-x-auto border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16" />
            <TableHead>{t("form.name")}</TableHead>
            <TableHead>{t("catalog.type")}</TableHead>
            <TableHead className="text-right">{t("catalog.cost")}</TableHead>
            <TableHead className="text-right">{t("catalog.price")}</TableHead>
            <TableHead className="text-right">{t("inv.total")}</TableHead>
            <TableHead>{t("common.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => {
            const image = assetUrl(item.imageKey);
            return (
              <TableRow
                key={item.id}
                tabIndex={0}
                className="cursor-pointer"
                onClick={() => onSelect(item)}
                onKeyDown={(event) => (event.key === "Enter" ? onSelect(item) : undefined)}
              >
                <TableCell>{image ? <img src={image} alt="" loading="lazy" className="size-10 border bg-field object-contain" /> : null}</TableCell>
                <TableCell>
                  <span className="font-semibold">{item.name}</span>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {item.sku}
                    {item.barcode ? ` • ${item.barcode}` : ""}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{t(`itemType.${item.itemType}`)}</Badge>
                </TableCell>
                <TableCell className="text-right font-mono">{item.costPriceSen === null ? "-" : formatSen(item.costPriceSen)}</TableCell>
                <TableCell className="text-right font-mono">{formatSen(item.sellingPriceSen)}</TableCell>
                <TableCell className="text-right font-mono">
                  {item.trackStock ? item.stock.reduce((sum, level) => sum + level.quantity, 0) : "-"}
                </TableCell>
                <TableCell>
                  <Badge variant={item.isActive ? "default" : "muted"}>{item.isActive ? t("form.active") : t("form.inactive")}</Badge>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
