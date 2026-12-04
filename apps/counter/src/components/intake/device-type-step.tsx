import { EmptyState, SelectableTile } from "@baiki/ui";
import { LaptopIcon, SmartphoneIcon, TabletIcon, WrenchIcon } from "lucide-react";
import type { ReactNode } from "react";
import { assetUrl, plural } from "../../lib/format";
import type { TaxonomyStepProps } from "./step-props";

function categoryIcon(slug: string): ReactNode {
  if (slug.includes("phone")) return <SmartphoneIcon />;
  if (slug.includes("tablet")) return <TabletIcon />;
  if (slug.includes("laptop")) return <LaptopIcon />;
  return <WrenchIcon />;
}

export function DeviceTypeStep({ tree, draft, onChange }: TaxonomyStepProps) {
  if (tree.length === 0) return <EmptyState>No repairable device types are configured.</EmptyState>;
  return (
    <div role="radiogroup" aria-label="Device type" className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {tree.map((category) => (
        <SelectableTile
          key={category.id}
          icon={categoryIcon(category.slug)}
          imageSrc={assetUrl(category.imageKey)}
          title={category.name}
          subtitle={plural(category.brands.length, "brand")}
          selected={draft.categoryId === category.id}
          onClick={() =>
            onChange(
              draft.categoryId === category.id
                ? {}
                : { categoryId: category.id, brandId: null, modelId: null, otherModel: false, customDevice: "" },
            )
          }
        />
      ))}
    </div>
  );
}
