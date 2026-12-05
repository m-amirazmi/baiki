import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Checkbox, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from "@baiki/ui";
import { stockMatrixQuery } from "../../lib/queries";
import { useDebounced } from "../../lib/use-debounced";
import { TablePager } from "../table-pager";
import { StockMatrixTable } from "./stock-matrix-table";

const PAGE_SIZE = 25;
const ANY = "ANY";

export function StockMatrixPanel() {
  const { t } = useT();
  const [search, setSearch] = useState("");
  const [itemType, setItemType] = useState<"RETAIL" | "PART" | typeof ANY>(ANY);
  const [lowOnly, setLowOnly] = useState(false);
  const [page, setPage] = useState(1);
  const term = useDebounced(search.trim());
  const { data, isPending } = useQuery(
    stockMatrixQuery({
      page,
      pageSize: PAGE_SIZE,
      search: term === "" ? undefined : term,
      itemType: itemType === ANY ? undefined : itemType,
      lowStockOnly: lowOnly ? true : undefined,
    }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          inputMode="search"
          className="max-w-sm"
          aria-label={t("form.search")}
          placeholder={t("inv.searchItems")}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <Select
          value={itemType}
          onValueChange={(value) => {
            setItemType(value === "RETAIL" || value === "PART" ? value : ANY);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-48" aria-label={t("catalog.type")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{t("form.allTypes")}</SelectItem>
            <SelectItem value="RETAIL">{t("itemType.RETAIL")}</SelectItem>
            <SelectItem value="PART">{t("itemType.PART")}</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex min-h-(--control-h) items-center gap-3">
          <Checkbox
            id="low-only"
            checked={lowOnly}
            onCheckedChange={(value) => {
              setLowOnly(value === true);
              setPage(1);
            }}
          />
          <Label htmlFor="low-only">{t("inv.lowOnly")}</Label>
        </div>
      </div>
      <StockMatrixTable matrix={data} loading={isPending} />
      <TablePager page={page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPageChange={setPage} />
    </div>
  );
}
