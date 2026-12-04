import { EmptyState, FormField, Input, SelectableTile } from "@baiki/ui";
import { PencilLineIcon, SmartphoneIcon } from "lucide-react";
import { findSelection } from "../../lib/intake-draft";
import type { TaxonomyStepProps } from "./step-props";

const gridClass = "grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3";

export function BrandModelStep({ tree, draft, onChange }: TaxonomyStepProps) {
  const { category, brand } = findSelection(tree, draft);
  if (!category) return <EmptyState>Choose a device type first.</EmptyState>;
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wider">Brand</h2>
        <div role="radiogroup" aria-label="Brand" className={gridClass}>
          {category.brands.map((item) => (
            <SelectableTile
              key={item.id}
              icon={<SmartphoneIcon />}
              title={item.name}
              subtitle={`${item.models.length} models`}
              selected={draft.brandId === item.id}
              onClick={() => onChange({ brandId: item.id, modelId: null, otherModel: false, customDevice: "" })}
            />
          ))}
        </div>
      </section>
      {brand ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wider">Model</h2>
          <div role="radiogroup" aria-label="Model" className={gridClass}>
            {brand.models.map((item) => (
              <SelectableTile
                key={item.id}
                title={item.name}
                selected={draft.modelId === item.id}
                onClick={() => onChange({ modelId: item.id, otherModel: false, customDevice: "" })}
              />
            ))}
            <SelectableTile
              icon={<PencilLineIcon />}
              title="Other model"
              subtitle="Not in the list"
              selected={draft.otherModel}
              onClick={() => onChange({ modelId: null, otherModel: true })}
            />
          </div>
          {draft.otherModel ? (
            <FormField label="Model name">
              {(control) => (
                <Input
                  {...control}
                  autoFocus
                  value={draft.customDevice}
                  onChange={(event) => onChange({ customDevice: event.target.value })}
                />
              )}
            </FormField>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
