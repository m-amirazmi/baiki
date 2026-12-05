import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from "@baiki/ui";
import { ITEM_TYPES, type InventoryItemDto, type ItemType } from "@baiki/shared";
import { PlusIcon } from "lucide-react";
import { itemsQuery } from "../../lib/queries";
import { useDebounced } from "../../lib/use-debounced";
import { CatalogItemFormModal } from "./catalog-item-form-modal";
import { CatalogItemTable } from "./catalog-item-table";

const ANY = "ANY";

export function CatalogItemsPanel() {
  const { t } = useT();
  const [search, setSearch] = useState("");
  const [type, setType] = useState<ItemType | typeof ANY>(ANY);
  const [editing, setEditing] = useState<{ item: InventoryItemDto | null } | null>(null);
  const term = useDebounced(search.trim());
  const { data, isPending } = useQuery(
    itemsQuery({ search: term === "" ? undefined : term, itemType: type === ANY ? undefined : type }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          inputMode="search"
          className="max-w-sm"
          aria-label={t("form.search")}
          placeholder={t("catalog.searchItems")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select value={type} onValueChange={(value) => setType(ITEM_TYPES.find((i) => i === value) ?? ANY)}>
          <SelectTrigger className="w-48" aria-label={t("catalog.type")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{t("form.allTypes")}</SelectItem>
            {ITEM_TYPES.map((i) => (
              <SelectItem key={i} value={i}>
                {t(`itemType.${i}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" className="ml-auto" onClick={() => setEditing({ item: null })}>
          <PlusIcon />
          {t("catalog.newItem")}
        </Button>
      </div>
      <CatalogItemTable items={data} loading={isPending} onSelect={(item) => setEditing({ item })} />
      <CatalogItemFormModal open={editing !== null} onOpenChange={(open) => (open ? undefined : setEditing(null))} item={editing?.item ?? null} />
    </div>
  );
}
