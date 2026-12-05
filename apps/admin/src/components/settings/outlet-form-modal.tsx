import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Checkbox, FormField, Input, Label, PhoneInput, useT } from "@baiki/ui";
import type { OutletDto } from "@baiki/shared";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { errorText } from "../../lib/error-text";
import { ModalActions } from "../modal-actions";
import { ResponsiveModal } from "../responsive-modal";

interface OutletFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Outlet being edited; null creates a new one. */
  outlet: OutletDto | null;
}

const CODE_PATTERN = /^[A-Z]{2,5}(-[A-Z]{2,5})?$/;

export function OutletFormModal({ open, onOpenChange, outlet }: OutletFormModalProps) {
  const { t } = useT();
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={outlet ? t("settings.editOutlet") : t("settings.newOutlet")}
      description={t("settings.outletHint")}
    >
      {/* Mounted only while open, so the form state starts fresh each time. */}
      <OutletForm outlet={outlet} onClose={() => onOpenChange(false)} />
    </ResponsiveModal>
  );
}

function OutletForm({ outlet, onClose }: { outlet: OutletDto | null; onClose: () => void }) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const [code, setCode] = useState(outlet?.code ?? "");
  const [name, setName] = useState(outlet?.name ?? "");
  const [address, setAddress] = useState(outlet?.address ?? "");
  const [phone, setPhone] = useState(outlet?.phone ?? "");
  const [isActive, setIsActive] = useState(outlet?.isActive ?? true);

  const save = useMutation({
    networkMode: "online",
    mutationFn: () => {
      const body = {
        code,
        name: name.trim(),
        address: address.trim() === "" ? null : address.trim(),
        phone: phone === "" ? null : phone,
      };
      return unwrap(outlet ? api.outlets({ id: outlet.id }).patch({ ...body, isActive }) : api.outlets.post(body));
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["outlets"] });
      onClose();
    },
  });

  const valid = CODE_PATTERN.test(code) && name.trim() !== "";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) save.mutate();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormField label={t("settings.outletCode")} helper={t("settings.outletCodeHint")}>
        {(control) => (
          <Input {...control} className="font-mono" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        )}
      </FormField>
      <FormField label={t("form.name")}>
        {(control) => <Input {...control} value={name} onChange={(e) => setName(e.target.value)} />}
      </FormField>
      <FormField label={t("settings.address")}>
        {(control) => <Input {...control} value={address} onChange={(e) => setAddress(e.target.value)} />}
      </FormField>
      <FormField label={t("common.phone")}>
        {(control) => <PhoneInput {...control} value={phone} onValueChange={setPhone} />}
      </FormField>
      {outlet ? (
        <div className="flex min-h-(--control-h) items-center gap-3">
          <Checkbox id="outlet-active" checked={isActive} onCheckedChange={(v) => setIsActive(v === true)} />
          <Label htmlFor="outlet-active">{t("form.active")}</Label>
        </div>
      ) : null}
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
