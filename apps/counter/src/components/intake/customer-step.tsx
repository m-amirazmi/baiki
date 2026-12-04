import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { FormField, Input, PhoneInput, useOnlineStatus, useT } from "@baiki/ui";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { isValidPhone } from "../../lib/intake-draft";
import type { StepProps } from "./step-props";

/** Repeat customers are autofilled by phone. Lookup is server-only, so offline it is skipped. */
export function CustomerStep({ draft, onChange }: StepProps) {
  const { t } = useT();
  const online = useOnlineStatus();
  const valid = isValidPhone(draft.phone);
  const lookup = useQuery({
    queryKey: ["customer", "lookup", draft.phone],
    queryFn: () => unwrap(api.customers.lookup.get({ query: { phone: draft.phone } })),
    enabled: online && valid,
    networkMode: "online",
    // A miss is never cached: the customer may be created by an intake moments later.
    staleTime: (query) => (query.state.data?.customer ? 60_000 : 0),
  });
  const found = lookup.data?.customer ?? null;

  useEffect(() => {
    if (found && draft.customerName.trim() === "") onChange({ customerName: found.name });
  }, [found, draft.customerName, onChange]);

  const phoneNote = !online
    ? t("intake.lookupOffline")
    : lookup.isFetching
      ? t("intake.lookupSearching")
      : found
        ? t("intake.returningCustomer", { name: found.name })
        : undefined;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <FormField
        label={t("intake.whatsappPhone")}
        helper={phoneNote}
        error={draft.phone !== "" && !valid ? t("intake.phoneInvalid") : undefined}
      >
        {(control) => (
          <PhoneInput {...control} value={draft.phone} onValueChange={(phone) => onChange({ phone })} />
        )}
      </FormField>
      <FormField label={t("intake.customerName")}>
        {(control) => (
          <Input
            {...control}
            autoComplete="name"
            value={draft.customerName}
            onChange={(event) => onChange({ customerName: event.target.value })}
          />
        )}
      </FormField>
    </div>
  );
}
