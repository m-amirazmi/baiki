import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatSen, type TechCatalogResult } from "@baiki/shared";
import {
  Button,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  useT,
} from "@baiki/ui";
import { searchCatalog } from "../lib/tech-api";
import { useDebounced } from "../lib/use-debounced";
import { ErrorLine } from "./error-line";

type CatalogItem = TechCatalogResult["items"][number];

interface CatalogPickerProps {
  techToken: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (itemId: string, quantity: number) => Promise<unknown>;
  pending: boolean;
  error: unknown;
}

/** Full-height sheet: search PART/SERVICE items at the ticket outlet, pick a quantity, add. */
export function CatalogPicker({ techToken, open, onOpenChange, onAdd, pending, error }: CatalogPickerProps) {
  const { t } = useT();
  const [search, setSearch] = useState("");
  const [quantity, setQuantity] = useState("1");
  const debounced = useDebounced(search.trim());
  const query = useQuery({
    queryKey: ["tech-catalog", techToken, debounced],
    queryFn: () => searchCatalog(techToken, debounced ? { search: debounced } : {}),
    enabled: open,
    retry: false,
  });
  const qty = Math.min(99, Math.max(1, Number.parseInt(quantity, 10) || 1));
  const add = (item: CatalogItem) => void onAdd(item.id, qty).then(() => onOpenChange(false), () => undefined);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="full">
        <SheetHeader>
          <SheetTitle>{t("tech.addItem")}</SheetTitle>
          <SheetDescription>{t("tech.searchCatalog")}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4 pb-4">
          <Input
            type="search"
            inputMode="search"
            aria-label={t("tech.searchCatalog")}
            placeholder={t("tech.searchCatalog")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            aria-label={t("tech.quantity")}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
          <ErrorLine error={error ?? query.error} />
          {query.data && query.data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("tech.noResults")}</p>
          ) : null}
          <ul className="flex flex-col gap-2">
            {query.data?.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 border bg-card p-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-bold">{item.name}</span>
                  <span className="font-mono text-sm text-muted-foreground">
                    {item.sku} · {formatSen(item.sellingPriceSen)}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {item.quantityAtOutlet === null ? t("tech.noStockTracking") : t("tech.stock", { qty: item.quantityAtOutlet })}
                  </span>
                </span>
                <Button type="button" disabled={pending} onClick={() => add(item)}>
                  {t("tech.add")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}
