import { EmptyState, FormField, Input, SelectableTile, useT } from "@baiki/ui";
import { PencilLineIcon, SmartphoneIcon } from "lucide-react";
import { assetUrl } from "../../lib/format";
import { findSelection } from "../../lib/intake-draft";
import type { TaxonomyStepProps } from "./step-props";
import { metaFor, TaxonomyMeta } from "./taxonomy-meta";

const gridClass = "grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3";

export function BrandModelStep({ tree, stats, draft, onChange }: TaxonomyStepProps) {
  const { t, tn } = useT();
  const { category, brand } = findSelection(tree, draft);
  if (!category) return <EmptyState>{t("intake.chooseDeviceFirst")}</EmptyState>;
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("intake.brand")}</h2>
        <div role="radiogroup" aria-label={t("intake.brand")} className={gridClass}>
          {category.brands.map((item) => (
            <SelectableTile
              key={item.id}
              size="lg"
              icon={<SmartphoneIcon />}
              imageSrc={assetUrl(item.logoKey)}
              title={item.name}
              subtitle={tn("intake.modelCount", item.models.length)}
              meta={stats ? <TaxonomyMeta stats={metaFor(stats, stats.brands[item.id], "topModelName")} /> : null}
              selected={draft.brandId === item.id}
              onClick={() => onChange({ brandId: item.id, modelId: null, otherModel: false, customDevice: "" })}
            />
          ))}
        </div>
      </section>
      {brand ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wider">{t("intake.model")}</h2>
          <div role="radiogroup" aria-label={t("intake.model")} className={gridClass}>
            {brand.models.map((item) => (
              <SelectableTile
                key={item.id}
                size="lg"
                icon={<SmartphoneIcon />}
                imageSrc={assetUrl(item.imageKey)}
                title={item.name}
                meta={stats ? <TaxonomyMeta stats={metaFor(stats, stats.models[item.id], "topIssueName")} /> : null}
                selected={draft.modelId === item.id}
                onClick={() => onChange({ modelId: item.id, otherModel: false, customDevice: "" })}
              />
            ))}
            <SelectableTile
              size="lg"
              icon={<PencilLineIcon />}
              title={t("intake.otherModel")}
              subtitle={t("intake.otherModelHint")}
              selected={draft.otherModel}
              onClick={() => onChange({ modelId: null, otherModel: true })}
            />
          </div>
          {draft.otherModel ? (
            <FormField label={t("intake.modelName")}>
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
