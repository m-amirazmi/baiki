import { useQuery } from "@tanstack/react-query";
import { Checkbox, EmptyState, Label, Skeleton, useT } from "@baiki/ui";
import { unitsQuery } from "../../lib/queries";

interface UnitChecklistProps {
  outletId: string;
  itemId: string;
  status: "IN_STOCK" | "DEFECTIVE";
  selected: readonly string[];
  onChange: (ids: string[]) => void;
}

/** Serialized units at one branch to move or write off. Quantity follows the selection. */
export function UnitChecklist({ outletId, itemId, status, selected, onChange }: UnitChecklistProps) {
  const { t, tn } = useT();
  const enabled = outletId !== "" && itemId !== "";
  const { data, isPending } = useQuery(unitsQuery({ outletId, itemId, status }, enabled));
  if (!enabled) return null;
  if (isPending) return <Skeleton className="h-24 w-full" />;
  if (!data || data.length === 0) return <EmptyState>{t("inv.noUnits")}</EmptyState>;
  const toggle = (id: string, checked: boolean) =>
    onChange(checked ? [...selected, id] : selected.filter((existing) => existing !== id));
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="pb-2 text-sm font-semibold uppercase tracking-wide">
        {t("inv.pickUnits")} • {tn("inv.selectedCount", selected.length)}
      </legend>
      <div className="flex max-h-56 flex-col overflow-y-auto border">
        {data.map((unit) => (
          <div key={unit.id} className="flex min-h-(--control-h) items-center gap-3 border-b px-3 last:border-b-0">
            <Checkbox
              id={`unit-${unit.id}`}
              checked={selected.includes(unit.id)}
              onCheckedChange={(value) => toggle(unit.id, value === true)}
            />
            <Label htmlFor={`unit-${unit.id}`} className="flex-1 font-mono normal-case">
              {unit.imeiOrSerial}
            </Label>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
