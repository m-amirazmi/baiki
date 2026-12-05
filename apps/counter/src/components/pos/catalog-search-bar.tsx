import { Badge, Button, Input, SegmentedToggle, useT } from "@baiki/ui";
import { ClipboardCheckIcon } from "lucide-react";

export type CatalogFilter = "ALL" | "RETAIL" | "SERVICE";

interface CatalogSearchBarProps {
  search: string;
  onSearch: (value: string) => void;
  filter: CatalogFilter;
  onFilter: (value: CatalogFilter) => void;
  readyCount: number;
  onOpenReady: () => void;
}

/** Text filter plus filter toggle. Barcode wedges are caught page-wide by `useBarcodeScanner`. */
export function CatalogSearchBar({ search, onSearch, filter, onFilter, readyCount, onOpenReady }: CatalogSearchBarProps) {
  const { t, tn } = useT();
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
        <Input
          type="search"
          aria-label={t("pos.searchLabel")}
          placeholder={t("pos.searchPlaceholder")}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
        <Button type="button" variant="outline" data-testid="open-ready-repairs" onClick={onOpenReady}>
          <ClipboardCheckIcon />
          {t("pos.readyRepairs")}
          <Badge variant="outline" className="font-mono">
            {readyCount}
          </Badge>
          <span className="sr-only">{tn("pos.readyRepairsCount", readyCount)}</span>
        </Button>
      </div>
      <SegmentedToggle
        aria-label={t("pos.searchLabel")}
        value={filter}
        onValueChange={onFilter}
        options={[
          { value: "ALL", label: t("pos.filter.all") },
          { value: "RETAIL", label: t("pos.filter.retail") },
          { value: "SERVICE", label: t("pos.filter.service") },
        ]}
      />
      <p className="text-sm text-muted-foreground">{t("pos.scanHint")}</p>
    </div>
  );
}
