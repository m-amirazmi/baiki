import {
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useT,
} from "@baiki/ui";
import type { CategoryTree } from "@baiki/shared";
import { NONE, type ItemForm } from "./item-form-state";

interface TaxonomySelectsProps {
  tree: CategoryTree[];
  form: ItemForm;
  onChange: (patch: Partial<ItemForm>) => void;
}

/** Optional category, brand and model links. Brand and model options follow the parent choice. */
export function TaxonomySelects({ tree, form, onChange }: TaxonomySelectsProps) {
  const { t } = useT();
  const category = tree.find((c) => c.id === form.categoryId);
  const brand = category?.brands.find((b) => b.id === form.brandId);
  const field = (
    label: string,
    value: string,
    options: readonly { id: string; name: string }[],
    set: (id: string) => void,
    disabled = false,
  ) => (
    <FormField label={label}>
      {(control) => (
        <Select value={value} onValueChange={set} disabled={disabled}>
          <SelectTrigger id={control.id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{t("form.none")}</SelectItem>
            {options.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {option.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {field(t("catalog.category"), form.categoryId, tree, (id) => onChange({ categoryId: id, brandId: NONE, modelId: NONE }))}
      {field(t("catalog.brand"), form.brandId, category?.brands ?? [], (id) => onChange({ brandId: id, modelId: NONE }), !category)}
      {field(t("catalog.model"), form.modelId, brand?.models ?? [], (id) => onChange({ modelId: id }), !brand)}
    </div>
  );
}
