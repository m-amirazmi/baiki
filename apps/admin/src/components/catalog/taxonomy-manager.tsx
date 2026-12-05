import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton, useT } from "@baiki/ui";
import { taxonomyQuery } from "../../lib/queries";
import { TaxonomyColumn } from "./taxonomy-column";
import { TaxonomyFormModal, type TaxonomyTarget } from "./taxonomy-form-modal";

/** Categories (with REPAIR/POS scopes), then the brands and models under the selection. */
export function TaxonomyManager() {
  const { t, tn } = useT();
  const { data: tree, isPending } = useQuery(taxonomyQuery());
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [brandId, setBrandId] = useState<string | null>(null);
  const [target, setTarget] = useState<TaxonomyTarget | null>(null);
  if (isPending || !tree) return <Skeleton className="h-64 w-full" />;

  const category = tree.find((c) => c.id === categoryId) ?? null;
  const brand = category?.brands.find((b) => b.id === brandId) ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <TaxonomyColumn
        title={t("catalog.category")}
        rows={tree.map((c) => ({
          id: c.id,
          name: c.name,
          imageKey: c.imageKey,
          isActive: c.isActive ?? true,
          subtitle: `${c.scopes.map((s) => t(`scope.${s}`)).join(" • ")} • ${tn("intake.brandCount", c.brands.length)}`,
        }))}
        selectedId={categoryId}
        onSelect={(id) => {
          setCategoryId(id);
          setBrandId(null);
        }}
        onEdit={(id) => setTarget({ kind: "CATEGORY", node: tree.find((c) => c.id === id) ?? null })}
        onAdd={() => setTarget({ kind: "CATEGORY", node: null })}
      />
      <TaxonomyColumn
        title={t("catalog.brand")}
        rows={(category?.brands ?? []).map((b) => ({
          id: b.id,
          name: b.name,
          imageKey: b.logoKey,
          isActive: b.isActive ?? true,
          subtitle: tn("intake.modelCount", b.models.length),
        }))}
        selectedId={brandId}
        onSelect={setBrandId}
        onEdit={(id) => setTarget({ kind: "BRAND", parentId: category?.id ?? "", node: category?.brands.find((b) => b.id === id) ?? null })}
        onAdd={() => category && setTarget({ kind: "BRAND", parentId: category.id, node: null })}
        placeholder={category ? undefined : t("tax.pickCategory")}
      />
      <TaxonomyColumn
        title={t("catalog.model")}
        rows={(brand?.models ?? []).map((m) => ({ id: m.id, name: m.name, imageKey: m.imageKey, isActive: m.isActive ?? true }))}
        selectedId={null}
        onSelect={() => undefined}
        onEdit={(id) => setTarget({ kind: "MODEL", parentId: brand?.id ?? "", node: brand?.models.find((m) => m.id === id) ?? null })}
        onAdd={() => brand && setTarget({ kind: "MODEL", parentId: brand.id, node: null })}
        placeholder={brand ? undefined : t("tax.pickBrand")}
      />
      <TaxonomyFormModal target={target} onClose={() => setTarget(null)} />
    </div>
  );
}
