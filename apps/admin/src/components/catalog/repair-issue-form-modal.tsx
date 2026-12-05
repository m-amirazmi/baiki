import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Checkbox, FormField, Input, Label, SelectableTile, useT } from "@baiki/ui";
import { REPAIR_ISSUE_SLUG_REGEX, type CategoryTree, type RepairIssueDto } from "@baiki/shared";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { errorText } from "../../lib/error-text";
import { ModalActions } from "../modal-actions";
import { QuantityField } from "../quantity-field";
import { ResponsiveModal } from "../responsive-modal";

interface RepairIssueFormModalProps {
  open: boolean;
  issue: RepairIssueDto | null;
  /** REPAIR-scoped categories the issue can apply to. */
  categories: CategoryTree[];
  onClose: () => void;
}

const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function RepairIssueFormModal({ open, issue, categories, onClose }: RepairIssueFormModalProps) {
  const { t } = useT();
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={t("issues.title")}
      description={t("issues.formHint")}
    >
      {/* Mounted only while open, so the form state starts fresh each time. */}
      {open ? <RepairIssueForm issue={issue} categories={categories} onClose={onClose} /> : null}
    </ResponsiveModal>
  );
}

function RepairIssueForm({ issue, categories, onClose }: Omit<RepairIssueFormModalProps, "open">) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const [name, setName] = useState(issue?.name ?? "");
  const [slug, setSlug] = useState(issue?.slug ?? "");
  const [categoryIds, setCategoryIds] = useState<string[]>(issue?.categoryIds ?? []);
  const [sortOrder, setSortOrder] = useState(String(issue?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(issue?.isActive ?? true);
  const finalSlug = slug.trim() || slugify(name);

  const save = useMutation({
    networkMode: "online",
    mutationFn: async (): Promise<void> => {
      const body = {
        name: name.trim(),
        slug: finalSlug,
        categoryIds,
        sortOrder: Number.parseInt(sortOrder || "0", 10),
        isActive,
      };
      await unwrap(issue ? api.taxonomy.issues({ id: issue.id }).patch(body) : api.taxonomy.issues.post(body));
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["taxonomy"] });
      onClose();
    },
  });

  const toggle = (id: string) =>
    setCategoryIds((current) => (current.includes(id) ? current.filter((c) => c !== id) : [...current, id]));
  const slugValid = REPAIR_ISSUE_SLUG_REGEX.test(finalSlug);
  const valid = name.trim() !== "" && slugValid;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) save.mutate();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormField label={t("form.name")}>
        {(control) => <Input {...control} value={name} onChange={(event) => setName(event.target.value)} />}
      </FormField>
      <FormField label={t("tax.slug")} helper={t("tax.slugHint")} error={slugValid || name === "" ? undefined : t("issues.slugInvalid")}>
        {(control) => (
          <Input
            {...control}
            className="font-mono"
            placeholder={slugify(name)}
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
          />
        )}
      </FormField>
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-2 text-sm font-semibold uppercase tracking-wide">{t("issues.categories")}</legend>
        <div role="group" className="grid gap-2 sm:grid-cols-2">
          {categories.map((category) => (
            <SelectableTile
              key={category.id}
              role="checkbox"
              title={category.name}
              selected={categoryIds.includes(category.id)}
              onClick={() => toggle(category.id)}
            />
          ))}
        </div>
        {categoryIds.length === 0 ? <p className="text-sm text-muted-foreground">{t("issues.noCategories")}</p> : null}
      </fieldset>
      <QuantityField label={t("tax.sortOrder")} value={sortOrder} onChange={setSortOrder} />
      <div className="flex min-h-(--control-h) items-center gap-3">
        <Checkbox id="issue-active" checked={isActive} onCheckedChange={(v) => setIsActive(v === true)} />
        <Label htmlFor="issue-active">{t("form.active")}</Label>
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
