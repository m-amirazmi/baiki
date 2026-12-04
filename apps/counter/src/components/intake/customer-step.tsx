import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { FormField, Input, PhoneInput, useOnlineStatus } from "@baiki/ui";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { isValidPhone } from "../../lib/intake-draft";
import type { StepProps } from "./step-props";

/** Repeat customers are autofilled by phone. Lookup is server-only, so offline it is skipped. */
export function CustomerStep({ draft, onChange }: StepProps) {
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
    ? "Offline: repeat-customer lookup is unavailable."
    : lookup.isFetching
      ? "Looking up customer..."
      : found
        ? `Returning customer: ${found.name}`
        : undefined;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <FormField
        label="WhatsApp phone"
        helper={phoneNote}
        error={draft.phone !== "" && !valid ? "Enter a valid Malaysian number, e.g. 0123456789" : undefined}
      >
        {(control) => (
          <PhoneInput {...control} value={draft.phone} onValueChange={(phone) => onChange({ phone })} />
        )}
      </FormField>
      <FormField label="Customer name">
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
