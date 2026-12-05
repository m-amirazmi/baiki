import { useState } from "react";
import { Button, EmptyState, SelectableTile, useT } from "@baiki/ui";
import { PencilIcon, PlusIcon, SmartphoneIcon } from "lucide-react";
import { assetUrl } from "../../lib/format";
import { findSelection } from "../../lib/intake-draft";
import { useSession } from "../../lib/session-context";
import { CatalogDialog, type CatalogDialogState } from "./catalog-dialog";
import type { TaxonomyStepProps } from "./step-props";
import { metaFor, TaxonomyMeta } from "./taxonomy-meta";

const gridClass = "grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3";

export function BrandModelStep({ tree, stats, draft, onChange }: TaxonomyStepProps) {
  const { t, tn } = useT();
  const { staff } = useSession();
  const owner = staff.role === "OWNER";
  const [managing, setManaging] = useState(false);
  const [dialog, setDialog] = useState<CatalogDialogState | null>(null);
  const { category, brand } = findSelection(tree, draft);
  if (!category) return <EmptyState>{t("intake.chooseDeviceFirst")}</EmptyState>;
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wider">{t("intake.brand")}</h2>
          {owner ? (
            <Button type="button" variant={managing ? "default" : "outline"} onClick={() => setManaging(!managing)}>
              <PencilIcon />
              {t(managing ? "intake.manageDone" : "intake.manage")}
            </Button>
          ) : null}
        </div>
        {managing ? <p className="text-sm text-muted-foreground">{t("intake.manageHint")}</p> : null}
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
              onClick={() =>
                managing
                  ? setDialog({ mode: "edit", edit: { kind: "brand", id: item.id }, name: item.name })
                  : onChange({ brandId: item.id, modelId: null })
              }
            />
          ))}
          {owner ? (
            <SelectableTile
              size="lg"
              icon={<PlusIcon />}
              title={t("intake.addBrand")}
              subtitle={t("intake.addBrandHint")}
              className="border-dashed"
              onClick={() =>
                setDialog({ mode: "create", target: { kind: "brand", categoryId: category.id }, sortOrder: category.brands.length + 1 })
              }
            />
          ) : null}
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
                onClick={() =>
                  managing
                    ? setDialog({ mode: "edit", edit: { kind: "model", id: item.id }, name: item.name })
                    : onChange({ modelId: item.id })
                }
              />
            ))}
            {owner ? (
              <SelectableTile
                size="lg"
                icon={<PlusIcon />}
                title={t("intake.addModel")}
                subtitle={t("intake.addModelHint")}
                className="border-dashed"
                onClick={() =>
                  setDialog({ mode: "create", target: { kind: "model", brandId: brand.id }, sortOrder: brand.models.length + 1 })
                }
              />
            ) : null}
          </div>
        </section>
      ) : null}
      {dialog ? <CatalogDialog key={JSON.stringify(dialog)} state={dialog} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
