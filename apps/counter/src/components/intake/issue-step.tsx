import { CurrencyInput, FormField, Input, Textarea, useT } from "@baiki/ui";
import type { StepProps } from "./step-props";

export function IssueStep({ draft, onChange }: StepProps) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-6">
      <FormField label={t("intake.reportedIssue")}>
        {(control) => (
          <Textarea
            {...control}
            rows={4}
            placeholder={t("intake.issuePlaceholder")}
            value={draft.reportedIssue}
            onChange={(event) => onChange({ reportedIssue: event.target.value })}
          />
        )}
      </FormField>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField label={t("intake.imeiOptional")}>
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
        <FormField label={t("intake.passcodeOptional")}>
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
        <FormField label={t("intake.estimatedCost")}>
          {(control) => (
            <CurrencyInput
              {...control}
              value={draft.estimatedCostSen}
              onValueChange={(estimatedCostSen) => onChange({ estimatedCostSen })}
            />
          )}
        </FormField>
        <FormField label={t("intake.depositPaid")}>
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
