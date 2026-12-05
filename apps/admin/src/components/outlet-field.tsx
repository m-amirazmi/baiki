import {
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useT,
} from "@baiki/ui";
import type { ReactNode } from "react";

export interface OutletOption {
  id: string;
  code: string;
  name: string;
}

interface OutletFieldProps {
  label: ReactNode;
  value: string;
  onValueChange: (outletId: string) => void;
  outlets: readonly OutletOption[];
  disabled?: boolean;
  /** Adds a leading option with this label whose value is `ALL_VALUE`. */
  allLabel?: string;
}

export const ALL_VALUE = "ALL";

export function OutletField({ label, value, onValueChange, outlets, disabled, allLabel }: OutletFieldProps) {
  const { t } = useT();
  return (
    <FormField label={label}>
      {(control) => (
        <Select value={value} onValueChange={onValueChange} disabled={disabled}>
          <SelectTrigger id={control.id} aria-invalid={control["aria-invalid"]}>
            <SelectValue placeholder={t("form.selectBranch")} />
          </SelectTrigger>
          <SelectContent>
            {allLabel ? <SelectItem value={ALL_VALUE}>{allLabel}</SelectItem> : null}
            {outlets.map((outlet) => (
              <SelectItem key={outlet.id} value={outlet.id}>
                {outlet.code} • {outlet.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );
}
