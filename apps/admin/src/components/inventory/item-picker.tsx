import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useT,
} from "@baiki/ui";
import type { InventoryItemDto } from "@baiki/shared";
import { itemsQuery } from "../../lib/queries";

interface ItemPickerProps {
  value: InventoryItemDto | null;
  onChange: (item: InventoryItemDto | null) => void;
}

/** Search box over a select of active stock-tracked items (RETAIL and PART). */
export function ItemPicker({ value, onChange }: ItemPickerProps) {
  const { t } = useT();
  const [search, setSearch] = useState("");
  const { data = [] } = useQuery(itemsQuery({}));
  const term = search.trim().toLowerCase();
  const items = data.filter(
    (item) =>
      item.trackStock &&
      item.isActive &&
      (term === "" || item.sku.toLowerCase().includes(term) || item.name.toLowerCase().includes(term) || item.id === value?.id),
  );
  return (
    <div className="flex flex-col gap-2">
      <FormField label={t("inv.item")}>
        {(control) => (
          <Select
            value={value?.id ?? ""}
            onValueChange={(id) => onChange(data.find((item) => item.id === id) ?? null)}
          >
            <SelectTrigger id={control.id} aria-invalid={control["aria-invalid"]}>
              <SelectValue placeholder={t("inv.selectItem")} />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.sku} • {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <Input
        type="search"
        inputMode="search"
        aria-label={t("inv.filterItems")}
        placeholder={t("inv.filterItems")}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
    </div>
  );
}
