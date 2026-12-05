import {
  FormField,
  Input,
  PhoneInput,
  SegmentedToggle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useT,
} from "@baiki/ui";
import { USER_ROLES, USER_STATUSES, type UserRole, type UserStatus } from "@baiki/shared";
import { OutletField, type OutletOption } from "../outlet-field";
import { needsLogin, type StaffForm } from "./staff-form-state";

interface StaffFormFieldsProps {
  form: StaffForm;
  onChange: (patch: Partial<StaffForm>) => void;
  editing: boolean;
  roles: readonly UserRole[];
  outlets: readonly OutletOption[];
  outletLocked: boolean;
}

export function StaffFormFields({ form, onChange, editing, roles, outlets, outletLocked }: StaffFormFieldsProps) {
  const { t } = useT();
  const login = needsLogin(form.role);
  return (
    <>
      <FormField label={t("form.name")}>
        {(control) => <Input {...control} value={form.name} onChange={(e) => onChange({ name: e.target.value })} />}
      </FormField>
      <FormField label={t("staff.role")}>
        {(control) => (
          <Select value={form.role} onValueChange={(value) => onChange({ role: USER_ROLES.find((r) => r === value) ?? form.role })}>
            <SelectTrigger id={control.id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roles.map((role) => (
                <SelectItem key={role} value={role}>
                  {t(`role.${role}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      {form.role !== "OWNER" ? (
        <OutletField label={t("form.outlet")} value={form.outletId} onValueChange={(outletId) => onChange({ outletId })} outlets={outlets} disabled={outletLocked} />
      ) : null}
      {login ? (
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label={t("bind.email")}>
            {(control) => (
              <Input {...control} type="email" inputMode="email" autoComplete="off" value={form.email} onChange={(e) => onChange({ email: e.target.value })} />
            )}
          </FormField>
          <FormField label={editing ? t("staff.newPassword") : t("bind.password")} helper={t("staff.passwordHint")}>
            {(control) => (
              <Input {...control} type="password" autoComplete="new-password" value={form.password} onChange={(e) => onChange({ password: e.target.value })} />
            )}
          </FormField>
        </div>
      ) : null}
      <FormField label={t("staff.whatsapp")} helper={t("staff.whatsappHint")}>
        {(control) => <PhoneInput {...control} value={form.phone} onValueChange={(phone) => onChange({ phone })} />}
      </FormField>
      <FormField label={editing ? t("staff.newPin") : t("staff.pin")} helper={editing ? t("staff.newPinHint") : t("staff.pinHint")}>
        {(control) => (
          <Input
            {...control}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            className="font-mono tracking-widest"
            value={form.pin}
            onChange={(e) => onChange({ pin: e.target.value.replace(/\D/g, "").slice(0, 4) })}
          />
        )}
      </FormField>
      {editing ? (
        <SegmentedToggle<UserStatus>
          aria-label={t("common.status")}
          value={form.status}
          onValueChange={(status) => onChange({ status })}
          options={USER_STATUSES.map((status) => ({ value: status, label: status === "ACTIVE" ? t("form.active") : t("form.inactive") }))}
          className="w-full [&>button]:flex-1"
        />
      ) : null}
    </>
  );
}
