import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useT } from "@baiki/ui";
import type { InventoryItemDto } from "@baiki/shared";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { errorText } from "../../lib/error-text";
import { taxonomyQuery } from "../../lib/queries";
import { ModalActions } from "../modal-actions";
import { ResponsiveModal } from "../responsive-modal";
import { emptyItemForm, formFromItem, isItemFormValid, toItemBody, type ItemForm } from "./item-form-state";
import { ItemFormFields } from "./item-form-fields";
import { TaxonomySelects } from "./taxonomy-select";

interface CatalogItemFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Item being edited; null creates a new one. */
  item: InventoryItemDto | null;
}

export function CatalogItemFormModal({ open, onOpenChange, item }: CatalogItemFormModalProps) {
  const { t } = useT();
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t("catalog.editItem") : t("catalog.newItem")}
      description={t("catalog.formHint")}
      className="max-w-2xl"
    >
      {/* Mounted only while open, so the form state starts fresh each time. */}
      <ItemForm item={item} onClose={() => onOpenChange(false)} />
    </ResponsiveModal>
  );
}

function ItemForm({ item, onClose }: { item: InventoryItemDto | null; onClose: () => void }) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const { data: tree = [] } = useQuery(taxonomyQuery());
  const [form, setForm] = useState<ItemForm>(item ? formFromItem(item) : emptyItemForm);

  const save = useMutation({
    networkMode: "online",
    mutationFn: () => {
      const body = toItemBody(form);
      return unwrap(item ? api.inventory.items({ id: item.id }).patch(body) : api.inventory.items.post(body));
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      onClose();
    },
  });

  const patch = (next: Partial<ItemForm>) => setForm((current) => ({ ...current, ...next }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isItemFormValid(form)) save.mutate();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <ItemFormFields form={form} onChange={patch} editing={item !== null} />
      <TaxonomySelects tree={tree} form={form} onChange={patch} />
      <ModalActions
        onCancel={onClose}
        submitLabel={t("form.save")}
        pending={save.isPending}
        disabled={!isItemFormValid(form)}
        error={save.error ? errorText(save.error, t) : null}
      />
    </form>
  );
}
