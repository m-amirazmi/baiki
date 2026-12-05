import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useT } from "@baiki/ui";
import { USER_ROLES, type StaffDto, type UserRole } from "@baiki/shared";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { errorText } from "../../lib/error-text";
import { useOutlets } from "../../lib/use-outlets";
import { ModalActions } from "../modal-actions";
import { ResponsiveModal } from "../responsive-modal";
import { StaffFormFields } from "./staff-form-fields";
import { emptyStaffForm, formFromStaff, isStaffFormValid, toCreateBody, toUpdateBody, type StaffForm } from "./staff-form-state";

interface StaffFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Member being edited; null creates a new one. */
  staff: StaffDto | null;
}

const FLOOR_ROLES: readonly UserRole[] = ["FRONTDESK", "TECHNICIAN"];

export function StaffFormModal({ open, onOpenChange, staff }: StaffFormModalProps) {
  const { t } = useT();
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={staff ? t("staff.edit") : t("staff.new")}
      description={t("staff.formHint")}
    >
      {/* Mounted only while open, so the form state starts fresh each time. */}
      <StaffEditor staff={staff} onClose={() => onOpenChange(false)} />
    </ResponsiveModal>
  );
}

function StaffEditor({ staff, onClose }: { staff: StaffDto | null; onClose: () => void }) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const { outlets, actionable, isOwner, defaultOutletId } = useOutlets();
  const [form, setForm] = useState<StaffForm>(staff ? formFromStaff(staff) : emptyStaffForm(defaultOutletId));

  const save = useMutation({
    networkMode: "online",
    mutationFn: async () => {
      if (!staff) return unwrap(api.staff.post(toCreateBody(form)));
      const body = toUpdateBody(form, staff);
      const updated = Object.keys(body).length > 0 ? await unwrap(api.staff({ id: staff.id }).patch(body)) : staff;
      if (form.pin !== "") await unwrap(api.staff({ id: staff.id }).pin.patch({ pin: form.pin }));
      return updated;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
      onClose();
    },
  });

  const valid = isStaffFormValid(form, staff !== null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) save.mutate();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <StaffFormFields
        form={form}
        onChange={(patch) => setForm((current) => ({ ...current, ...patch }))}
        editing={staff !== null}
        roles={isOwner ? USER_ROLES : FLOOR_ROLES}
        outlets={isOwner ? outlets : actionable}
        outletLocked={!isOwner}
      />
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
