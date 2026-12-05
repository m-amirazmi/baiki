import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Checkbox, FormField, Input, Label, useT } from "@baiki/ui";
import { TAXONOMY_SCOPES, type CategoryTree, type TaxonomyScope } from "@baiki/shared";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { errorText } from "../../lib/error-text";
import { ImageField } from "../image-field";
import { ModalActions } from "../modal-actions";
import { QuantityField } from "../quantity-field";
import { ResponsiveModal } from "../responsive-modal";

export type BrandNode = CategoryTree["brands"][number];
export type ModelNode = BrandNode["models"][number];

export type TaxonomyTarget =
  | { kind: "CATEGORY"; node: CategoryTree | null }
  | { kind: "BRAND"; parentId: string; node: BrandNode | null }
  | { kind: "MODEL"; parentId: string; node: ModelNode | null };

interface TaxonomyFormModalProps {
  target: TaxonomyTarget | null;
  onClose: () => void;
}

const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

function initialImage(target: TaxonomyTarget): string | null {
  if (target.kind === "BRAND") return target.node?.logoKey ?? null;
  return target.node?.imageKey ?? null;
}

export function TaxonomyFormModal({ target, onClose }: TaxonomyFormModalProps) {
  const { t } = useT();
  return (
    <ResponsiveModal
      open={target !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={target ? t(`tax.title.${target.kind}`) : ""}
      description={t("tax.formHint")}
    >
      {/* Mounted only while open, so the form state starts fresh each time. */}
      {target ? <TaxonomyForm target={target} onClose={onClose} /> : null}
    </ResponsiveModal>
  );
}

function TaxonomyForm({ target, onClose }: { target: TaxonomyTarget; onClose: () => void }) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const node = target.node;
  const [name, setName] = useState(node?.name ?? "");
  const [slug, setSlug] = useState(target.kind === "CATEGORY" ? (target.node?.slug ?? "") : "");
  const [scopes, setScopes] = useState<TaxonomyScope[]>(
    target.kind === "CATEGORY" && target.node ? target.node.scopes : ["REPAIR", "POS"],
  );
  const [imageKey, setImageKey] = useState<string | null>(initialImage(target));
  const [sortOrder, setSortOrder] = useState(String(node?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(node?.isActive ?? true);

  const save = useMutation({
    networkMode: "online",
    mutationFn: async (): Promise<void> => {
      const common = { name: name.trim(), sortOrder: Number.parseInt(sortOrder || "0", 10), isActive };
      const id = node?.id;
      if (target.kind === "CATEGORY") {
        const body = { ...common, slug: slug || slugify(name), imageKey, scopes };
        await unwrap(id ? api.taxonomy.categories({ id }).patch(body) : api.taxonomy.categories.post(body));
      } else if (target.kind === "BRAND") {
        const body = { ...common, categoryId: target.parentId, logoKey: imageKey };
        await unwrap(id ? api.taxonomy.brands({ id }).patch(body) : api.taxonomy.brands.post(body));
      } else {
        const body = { ...common, brandId: target.parentId, imageKey };
        await unwrap(id ? api.taxonomy.models({ id }).patch(body) : api.taxonomy.models.post(body));
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["taxonomy"] });
      onClose();
    },
  });

  const toggleScope = (scope: TaxonomyScope, on: boolean) =>
    setScopes((current) => (on ? [...current, scope] : current.filter((s) => s !== scope)));
  const valid = name.trim() !== "" && (target.kind !== "CATEGORY" || scopes.length > 0);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) save.mutate();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormField label={t("form.name")}>
        {(control) => <Input {...control} value={name} onChange={(event) => setName(event.target.value)} />}
      </FormField>
      {target.kind === "CATEGORY" ? (
        <>
          <FormField label={t("tax.slug")} helper={t("tax.slugHint")}>
            {(control) => (
              <Input {...control} className="font-mono" placeholder={slugify(name)} value={slug} onChange={(event) => setSlug(event.target.value)} />
            )}
          </FormField>
          <fieldset className="flex flex-col gap-1">
            <legend className="pb-2 text-sm font-semibold uppercase tracking-wide">{t("tax.scopes")}</legend>
            {TAXONOMY_SCOPES.map((scope) => (
              <div key={scope} className="flex min-h-(--control-h) items-center gap-3">
                <Checkbox id={`scope-${scope}`} checked={scopes.includes(scope)} onCheckedChange={(v) => toggleScope(scope, v === true)} />
                <Label htmlFor={`scope-${scope}`}>{t(`scope.${scope}`)}</Label>
              </div>
            ))}
          </fieldset>
        </>
      ) : null}
      <ImageField folder="taxonomy" imageKey={imageKey} onChange={setImageKey} />
      <QuantityField label={t("tax.sortOrder")} value={sortOrder} onChange={setSortOrder} />
      <div className="flex min-h-(--control-h) items-center gap-3">
        <Checkbox id="tax-active" checked={isActive} onCheckedChange={(v) => setIsActive(v === true)} />
        <Label htmlFor="tax-active">{t("form.active")}</Label>
      </div>
      <ModalActions
        onCancel={onClose}
        submitLabel={t("form.save")}
        pending={save.isPending}
        disabled={!valid}
        error={save.error ? errorText(save.error, t) : null}
      />
    </form>
  );
}
