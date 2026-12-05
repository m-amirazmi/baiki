import { useState, type FormEvent } from "react";
import { Button, FormField, Input, useOnlineStatus, useT } from "@baiki/ui";
import { ApiRequestError } from "../../lib/api-error";
import { errorKey } from "../../lib/error-keys";
import { useCatalogMutations, type CatalogEdit, type CatalogTarget } from "../../lib/taxonomy-mutations";
import { OfflineNotice } from "../offline-notice";
import { ResponsiveModal } from "../responsive-modal";

export type CatalogDialogState =
  | { mode: "create"; target: CatalogTarget; sortOrder: number }
  | { mode: "edit"; edit: CatalogEdit; name: string };

interface CatalogDialogProps {
  state: CatalogDialogState;
  onClose: () => void;
}

/** Owner-only create / rename / remove for a brand or model. Mount only for the owner, keyed per target. */
export function CatalogDialog({ state, onClose }: CatalogDialogProps) {
  const { t } = useT();
  const online = useOnlineStatus();
  const { create, rename, remove } = useCatalogMutations(onClose);
  const [name, setName] = useState(state.mode === "edit" ? state.name : "");
  const [confirming, setConfirming] = useState(false);
  const kind = state.mode === "create" ? state.target.kind : state.edit.kind;
  const title =
    state.mode === "edit"
      ? t(kind === "brand" ? "intake.editBrand" : "intake.editModel")
      : t(kind === "brand" ? "intake.newBrandTitle" : "intake.newModelTitle");
  const pending = create.isPending || rename.isPending || remove.isPending;
  const error = create.error ?? rename.error ?? remove.error;
  const trimmed = name.trim();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!trimmed || pending || !online) return;
    if (state.mode === "create") create.mutate({ target: state.target, name: trimmed, sortOrder: state.sortOrder });
    else rename.mutate({ edit: state.edit, name: trimmed });
  };

  return (
    <ResponsiveModal open onOpenChange={(open) => !open && onClose()} title={title} description={t("intake.catalogDescription")}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {!online ? <OfflineNotice>{t("intake.catalogOffline")}</OfflineNotice> : null}
        <FormField
          label={t(kind === "brand" ? "intake.brandName" : "intake.modelName")}
          error={error ? t(errorKey(error instanceof ApiRequestError ? error.code : null)) : undefined}
        >
          {(control) => <Input {...control} autoFocus value={name} onChange={(event) => setName(event.target.value)} />}
        </FormField>
        <div className="flex flex-wrap justify-between gap-2">
          {state.mode === "edit" ? (
            <Button
              type="button"
              variant="destructive"
              disabled={pending || !online}
              onClick={() => (confirming ? remove.mutate(state.edit) : setConfirming(true))}
            >
              {confirming ? t("intake.confirmRemove") : t("intake.remove")}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t("intake.cancel")}
            </Button>
            <Button type="submit" disabled={!trimmed || pending || !online}>
              {t("intake.save")}
            </Button>
          </div>
        </div>
      </form>
    </ResponsiveModal>
  );
}
