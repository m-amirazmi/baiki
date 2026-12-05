import { EmptyState, SelectableTile, useT } from "@baiki/ui";
import { LaptopIcon, SmartphoneIcon, TabletIcon, WrenchIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { CategoryTree } from "@baiki/shared";
import { assetUrl } from "../../lib/format";
import type { TaxonomyStepProps } from "./step-props";
import { metaFor, TaxonomyMeta } from "./taxonomy-meta";

function categoryIcon(slug: string): ReactNode {
  if (slug.includes("phone")) return <SmartphoneIcon />;
  if (slug.includes("tablet")) return <TabletIcon />;
  if (slug.includes("laptop")) return <LaptopIcon />;
  return <WrenchIcon />;
}

const countModels = (category: CategoryTree): number => category.brands.reduce((n, b) => n + b.models.length, 0);

export function DeviceTypeStep({ tree, stats, draft, onChange }: TaxonomyStepProps) {
  const { t, tn } = useT();
  if (tree.length === 0) return <EmptyState>{t("intake.noDeviceTypes")}</EmptyState>;
  return (
    <div role="radiogroup" aria-label={t("intake.deviceType")} className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {tree.map((category) => (
        <SelectableTile
          key={category.id}
          size="lg"
          icon={categoryIcon(category.slug)}
          imageSrc={assetUrl(category.imageKey)}
          title={category.name}
          subtitle={`${tn("intake.brandCount", category.brands.length)} · ${tn("intake.modelCount", countModels(category))}`}
          meta={stats ? <TaxonomyMeta stats={metaFor(stats, stats.categories[category.id], "topModelName")} /> : null}
          selected={draft.categoryId === category.id}
          onClick={() =>
            onChange(
              draft.categoryId === category.id
                ? {}
                : { categoryId: category.id, brandId: null, modelId: null, otherModel: false, customDevice: "", issueIds: [] },
            )
          }
        />
      ))}
    </div>
  );
}
