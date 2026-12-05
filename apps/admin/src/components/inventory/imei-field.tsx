import { FormField, Textarea, useT } from "@baiki/ui";
import type { ParsedImeis } from "../../lib/imei";

interface ImeiFieldProps {
  value: string;
  onChange: (text: string) => void;
  parsed: ParsedImeis;
}

/** One serial per line. Shows the live count and any rejected tokens. */
export function ImeiField({ value, onChange, parsed }: ImeiFieldProps) {
  const { t, tn } = useT();
  const problem =
    parsed.invalid.length > 0
      ? t("inv.imeiInvalid", { values: parsed.invalid.slice(0, 3).join(", ") })
      : parsed.duplicates.length > 0
        ? t("inv.imeiDuplicate", { values: parsed.duplicates.slice(0, 3).join(", ") })
        : undefined;
  return (
    <FormField label={t("common.imei")} error={problem} helper={tn("inv.imeiCount", parsed.imeis.length)}>
      {(control) => (
        <Textarea
          {...control}
          rows={4}
          className="font-mono"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder={t("inv.imeiPlaceholder")}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </FormField>
  );
}
