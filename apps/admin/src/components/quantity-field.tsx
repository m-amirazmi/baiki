import { FormField, Input } from "@baiki/ui";
import type { ReactNode } from "react";

interface QuantityFieldProps {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  helper?: ReactNode;
}

/** Whole-number entry with the numeric keypad. Keeps digits only. */
export function QuantityField({ label, value, onChange, readOnly, helper }: QuantityFieldProps) {
  return (
    <FormField label={label} helper={helper}>
      {(control) => (
        <Input
          {...control}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          readOnly={readOnly}
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
        />
      )}
    </FormField>
  );
}
