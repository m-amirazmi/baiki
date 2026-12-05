import { Badge, Button, EmptyState, InfoMeta, SelectableTile, useT } from "@baiki/ui";
import { PackageIcon, StoreIcon } from "lucide-react";
import { formatSen } from "@baiki/shared";
import type { CatalogRow } from "../../lib/db";
import { assetUrl } from "../../lib/format";

const MAX_TILES = 120;

interface CatalogGridProps {
  items: CatalogRow[];
  online: boolean;
  /** Units still sellable (cached balance minus unsynced sales and the cart), or null when stock is not tracked. */
  availableFor: (item: CatalogRow) => number | null;
  onAdd: (item: CatalogRow) => void;
  onShowStock: (item: CatalogRow) => void;
}

export function CatalogGrid({ items, online, availableFor, onAdd, onShowStock }: CatalogGridProps) {
  const { t } = useT();
  if (items.length === 0) return <EmptyState>{t("pos.noItems")}</EmptyState>;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.slice(0, MAX_TILES).map((item) => {
        const available = availableFor(item);
        const outOfStock = available !== null && available <= 0;
        const onlineOnly = item.isSerialized && !online;
        return (
          <div key={item.id} className="flex gap-2" data-testid="catalog-tile" data-sku={item.sku}>
            <SelectableTile
              className="min-w-0 flex-1"
              icon={<PackageIcon />}
              imageSrc={assetUrl(item.imageKey)}
              title={item.name}
              disabled={outOfStock || onlineOnly}
              onClick={() => onAdd(item)}
              subtitle={
                <span className="flex flex-col">
                  <span className="font-mono">
                    {formatSen(item.sellingPriceSen)} · {item.sku}
                  </span>
                  {onlineOnly ? (
                    <Badge variant="outline" className="self-start" title={t("pos.serialOfflineDisabled")}>
                      {t("pos.onlineOnly")}
                    </Badge>
                  ) : available !== null ? (
                    outOfStock ? (
                    <span>{t("pos.outOfStock")}</span>
                  ) : (
                    <InfoMeta label="stock" value={available} />
                  )
                  ) : null}
                </span>
              }
            />
            {item.trackStock ? (
              <Button type="button" variant="outline" size="icon" aria-label={t("pos.crossBranch.open")} onClick={() => onShowStock(item)}>
                <StoreIcon />
              </Button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
