import { Checkbox, CurrencyInput, FormField, Input, Label, SelectableTile, useT } from "@baiki/ui";
import { ITEM_TYPES } from "@baiki/shared";
import { ImageField } from "../image-field";
import { QuantityField } from "../quantity-field";
import type { ItemForm } from "./item-form-state";

interface ItemFormFieldsProps {
  form: ItemForm;
  onChange: (patch: Partial<ItemForm>) => void;
  /** Stock flags cannot flip once stock exists, so editing locks them visually. */
  editing: boolean;
}

export function ItemFormFields({ form, onChange, editing }: ItemFormFieldsProps) {
  const { t } = useT();
  const service = form.itemType === "SERVICE";
  const flag = (id: string, label: string, checked: boolean, disabled: boolean, set: (value: boolean) => void) => (
    <div className="flex min-h-(--control-h) items-center gap-3">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(value) => set(value === true)} />
      <Label htmlFor={id}>{label}</Label>
    </div>
  );
  return (
    <>
      <div role="radiogroup" aria-label={t("catalog.type")} className="grid gap-2 sm:grid-cols-3">
        {ITEM_TYPES.map((type) => (
          <SelectableTile
            key={type}
            title={t(`itemType.${type}`)}
            selected={form.itemType === type}
            onClick={() =>
              onChange({
                itemType: type,
                ...(type === "SERVICE" ? { trackStock: false, isSerialized: false } : { trackStock: true }),
              })
            }
          />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField label={t("catalog.sku")}>
          {(control) => <Input {...control} className="font-mono" value={form.sku} onChange={(e) => onChange({ sku: e.target.value })} />}
        </FormField>
        <FormField label={t("catalog.barcode")}>
          {(control) => (
            <Input {...control} className="font-mono" inputMode="numeric" value={form.barcode} onChange={(e) => onChange({ barcode: e.target.value })} />
          )}
        </FormField>
      </div>
      <FormField label={t("form.name")}>
        {(control) => <Input {...control} value={form.name} onChange={(e) => onChange({ name: e.target.value })} />}
      </FormField>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField label={t("catalog.cost")}>
          {(control) => <CurrencyInput {...control} value={form.costPriceSen} onValueChange={(costPriceSen) => onChange({ costPriceSen })} />}
        </FormField>
        <FormField label={t("catalog.price")}>
          {(control) => (
            <CurrencyInput {...control} value={form.sellingPriceSen} onValueChange={(sellingPriceSen) => onChange({ sellingPriceSen })} />
          )}
        </FormField>
      </div>
      {!service ? (
        <div className="grid gap-x-4 md:grid-cols-2">
          {flag("track-stock", t("catalog.trackStock"), form.trackStock || form.isSerialized, editing || form.isSerialized, (trackStock) => onChange({ trackStock }))}
          {flag("serialized", t("catalog.serialized"), form.isSerialized, editing, (isSerialized) => onChange({ isSerialized, trackStock: true }))}
          <QuantityField label={t("catalog.lowStock")} value={form.lowStockThreshold} onChange={(lowStockThreshold) => onChange({ lowStockThreshold })} />
        </div>
      ) : null}
      <ImageField folder="catalog" imageKey={form.imageKey} onChange={(imageKey) => onChange({ imageKey })} />
      {flag("item-active", t("form.active"), form.isActive, false, (isActive) => onChange({ isActive }))}
    </>
  );
}
