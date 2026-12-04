import { CurrencyInput, FormField, Input, Textarea } from "@baiki/ui";
import type { StepProps } from "./step-props";

export function IssueStep({ draft, onChange }: StepProps) {
  return (
    <div className="flex flex-col gap-6">
      <FormField label="Reported issue">
        {(control) => (
          <Textarea
            {...control}
            rows={4}
            placeholder="Cracked screen, battery drains fast, no charging..."
            value={draft.reportedIssue}
            onChange={(event) => onChange({ reportedIssue: event.target.value })}
          />
        )}
      </FormField>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField label="IMEI / serial (optional)">
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              autoComplete="off"
              className="font-mono"
              value={draft.imei}
              onChange={(event) => onChange({ imei: event.target.value })}
            />
          )}
        </FormField>
        <FormField label="Passcode (optional)">
          {(control) => (
            <Input
              {...control}
              autoComplete="off"
              className="font-mono"
              value={draft.passcode}
              onChange={(event) => onChange({ passcode: event.target.value })}
            />
          )}
        </FormField>
        <FormField label="Estimated cost">
          {(control) => (
            <CurrencyInput
              {...control}
              value={draft.estimatedCostSen}
              onValueChange={(estimatedCostSen) => onChange({ estimatedCostSen })}
            />
          )}
        </FormField>
        <FormField label="Deposit paid">
          {(control) => (
            <CurrencyInput
              {...control}
              value={draft.depositPaidSen}
              onValueChange={(depositPaidSen) => onChange({ depositPaidSen })}
            />
          )}
        </FormField>
      </div>
    </div>
  );
}
