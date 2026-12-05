import { useEffect, useRef, useState } from "react";
import { Button, FormField, Input, PhoneInput, useT } from "@baiki/ui";
import { PencilIcon } from "lucide-react";
import type { CustomerLookup } from "../../lib/use-customer-lookup";
import { CustomerContextPanel } from "./customer-context-panel";
import type { StepProps } from "./step-props";

interface CustomerStepProps extends StepProps {
  lookup: CustomerLookup;
}

/** Phone first: a match fills the name and shows the customer's open tickets, history and stats beside the form. */
export function CustomerStep({ draft, onChange, lookup }: CustomerStepProps) {
  const { t } = useT();
  const found = lookup.data?.customer ?? null;
  // Edit mode belongs to one customer: a different match shows its confirmed name again.
  const [editingFor, setEditingFor] = useState<string | null>(null);
  // Autofill once per matched customer. A new match replaces the name we filled before, never one staff typed.
  const filledFor = useRef<{ id: string; name: string } | null>(null);

  const missed = lookup.data !== undefined && found === null;
  useEffect(() => {
    const name = draft.customerName.trim();
    // The number now belongs to nobody: drop the name we filled for the previous match.
    if (missed && filledFor.current && name === filledFor.current.name) {
      filledFor.current = null;
      onChange({ customerName: "" });
    }
    if (!found || filledFor.current?.id === found.id) return;
    const previous = filledFor.current?.name;
    filledFor.current = { id: found.id, name: found.name };
    if (name === "" || name === previous) onChange({ customerName: found.name });
  }, [found, missed, draft.customerName, onChange]);

  const phoneNote = !lookup.online
    ? t("intake.lookupOffline")
    : lookup.isFetching
      ? t("intake.lookupSearching")
      : found
        ? t("intake.returningCustomer", { name: found.name })
        : undefined;
  const confirmed = found !== null && editingFor !== found.id && draft.customerName === found.name;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex flex-col gap-6">
        <FormField
          label={t("intake.whatsappPhone")}
          helper={phoneNote}
          error={draft.phone !== "" && !lookup.valid ? t("intake.phoneInvalid") : undefined}
        >
          {(control) => (
            <PhoneInput {...control} autoFocus value={draft.phone} onValueChange={(phone) => onChange({ phone })} />
          )}
        </FormField>
        {confirmed ? (
          <div className="afix-accent-bar flex items-end justify-between gap-3 border bg-card p-4">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                {t("intake.customerName")}
              </span>
              <span data-testid="confirmed-customer-name" className="truncate text-lg font-bold">
                {draft.customerName}
              </span>
            </div>
            <Button type="button" variant="outline" onClick={() => setEditingFor(found?.id ?? null)}>
              <PencilIcon />
              {t("intake.editName")}
            </Button>
          </div>
        ) : (
          <FormField label={t("intake.customerName")}>
            {(control) => (
              <Input
                {...control}
                autoComplete="name"
                autoFocus={found !== null && editingFor === found.id}
                value={draft.customerName}
                onChange={(event) => onChange({ customerName: event.target.value })}
              />
            )}
          </FormField>
        )}
      </div>
      <CustomerContextPanel lookup={lookup} />
    </div>
  );
}
