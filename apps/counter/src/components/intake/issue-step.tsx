import { CurrencyInput, FormField, Input, Textarea, useT } from "@baiki/ui";
import { findSelection } from "../../lib/intake-draft";
import { IssuePicker } from "./issue-picker";
import type { TaxonomyStepProps } from "./step-props";

export function IssueStep({ draft, onChange, tree }: TaxonomyStepProps) {
  const { t } = useT();
  const issues = findSelection(tree, draft).category?.issues ?? [];
  return (
    <div className="flex flex-col gap-6">
      {issues.length > 0 ? (
        <IssuePicker issues={issues} selectedIds={draft.issueIds} onChange={(issueIds) => onChange({ issueIds })} />
      ) : null}
      <FormField label={t(issues.length > 0 ? "intake.issueDetailOptional" : "intake.reportedIssue")}>
        {(control) => (
          <Textarea
            {...control}
            rows={4}
            placeholder={t(issues.length > 0 ? "intake.issueDetailPlaceholder" : "intake.issuePlaceholder")}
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
